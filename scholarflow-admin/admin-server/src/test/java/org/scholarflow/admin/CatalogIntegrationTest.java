package org.scholarflow.admin;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:catalog;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
    "spring.datasource.username=sa", "spring.datasource.password=",
    "spring.sql.init.schema-locations=classpath:test-schema.sql",
    "ADMIN_JWT_KEY=dGVzdC1vbmx5LXNpZ25pbmcta2V5LTMyaXNvYnl0ZXM=",
    "CATALOG_FEED_KEY=integration-test-catalog-feed-key-123",
    "ADMIN_PASSWORD_HASH=${catalog.test.hash}"
})
@AutoConfigureMockMvc
class CatalogIntegrationTest {
    static {
        System.setProperty("catalog.test.hash",
            new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder().encode("test-password"));
    }

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    @Test
    void authenticatesAndManagesCatalog() throws Exception {
        String meeting = "/api/catalog/meeting";
        mvc.perform(get(meeting)).andExpect(status().isUnauthorized());
        mvc.perform(get("/internal/catalog/meeting")).andExpect(status().isUnauthorized());
        String login = mvc.perform(post("/api/session").contentType(APPLICATION_JSON)
                .content("{\"username\":\"admin\",\"password\":\"test-password\"}"))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String authorization = "Bearer " + json.readTree(login).get("token").asText();

        String created = mvc.perform(post(meeting).header("Authorization", authorization)
                .contentType(APPLICATION_JSON).content("{\"title\":\"Example Meeting\",\"ccfLevel\":\"A\"}"))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        mvc.perform(get("/internal/catalog/meeting")
                .header("X-Catalog-Key", "integration-test-catalog-feed-key-123"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].title").value("Example Meeting"));
        String claimPath = "/internal/catalog/index/claim";
        String resultPath = "/internal/catalog/index/result";
        String key = "integration-test-catalog-feed-key-123";
        mvc.perform(post(claimPath)).andExpect(status().isUnauthorized());
        var claimed = json.readTree(mvc.perform(post(claimPath).header("X-Catalog-Key", key))
            .andExpect(status().isOk()).andExpect(jsonPath("$.resource.title").value("Example Meeting"))
            .andReturn().getResponse().getContentAsString());
        String detail = meeting + "/" + json.readTree(created).get("id").asLong();
        mvc.perform(get(detail).header("Authorization", authorization))
            .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("Example Meeting"));
        mvc.perform(get(meeting + "/summary").header("Authorization", authorization))
            .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1))
            .andExpect(jsonPath("$.gradeA").value(1)).andExpect(jsonPath("$.pending").value(1))
            .andExpect(jsonPath("$.upcoming").value(0));
        mvc.perform(put(detail).header("Authorization", authorization).contentType(APPLICATION_JSON)
                .content("{\"title\":\"Example Meeting\",\"ccfLevel\":\"B\",\"deadline\":\"2027-01-20\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.deadline").value("2027-01-20"));
        var acknowledged = json.createObjectNode()
            .put("resourceId", claimed.get("resourceId").asLong())
            .put("revision", claimed.get("revision").asLong())
            .put("leaseToken", claimed.get("leaseToken").asText()).put("success", true);
        mvc.perform(post(resultPath).header("X-Catalog-Key", key)
                .contentType(APPLICATION_JSON).content(acknowledged.toString()))
            .andExpect(status().isNoContent());
        var refreshed = json.readTree(mvc.perform(post(claimPath).header("X-Catalog-Key", key))
            .andExpect(status().isOk()).andExpect(jsonPath("$.resource.ccfLevel").value("B"))
            .andReturn().getResponse().getContentAsString());
        acknowledged.put("revision", refreshed.get("revision").asLong())
            .put("leaseToken", refreshed.get("leaseToken").asText()).put("success", false);
        mvc.perform(post(resultPath).header("X-Catalog-Key", key)
                .contentType(APPLICATION_JSON).content(acknowledged.toString()))
            .andExpect(status().isNoContent());
        mvc.perform(post(claimPath).header("X-Catalog-Key", key)).andExpect(status().isNoContent());
        mvc.perform(get(meeting).header("Authorization", authorization).param("level", "B"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1));

        mvc.perform(post(meeting + "/import").header("Authorization", authorization)
                .contentType(APPLICATION_JSON).content("""
                    [{"title":"Rollback Me","ccfLevel":"A"},{"title":"Example Meeting","ccfLevel":"A"}]
                    """))
            .andExpect(status().isConflict());
        mvc.perform(get(meeting + "/export").header("Authorization", authorization))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));

        mvc.perform(post("/api/catalog/journal").header("Authorization", authorization)
                .contentType(APPLICATION_JSON).content("""
                    {"title":"Example Journal","ccfLevel":"A","issn":"1234-567X"}
                    """))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.issn").value("1234-567X"));
        mvc.perform(get("/api/catalog/stats").header("Authorization", authorization))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
        mvc.perform(delete(detail).header("Authorization", authorization)).andExpect(status().isNoContent());
        mvc.perform(get(detail).header("Authorization", authorization)).andExpect(status().isNotFound());
    }

    @Test
    void accountsEnforcePermissionsAndRecordAuditEvents() throws Exception {
        String admin = login("admin", "test-password");
        mvc.perform(post("/api/admin/users").header("Authorization", admin).contentType(APPLICATION_JSON)
                .content("""
                    {"username":"report-user","role":"VIEWER","password":"report-password"}
                    """))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.passwordHash").doesNotExist());

        String viewer = login("report-user", "report-password");
        mvc.perform(get("/api/catalog/meeting").header("Authorization", viewer)).andExpect(status().isOk());
        mvc.perform(post("/api/catalog/index/rebuild").header("Authorization", viewer)).andExpect(status().isForbidden());
        mvc.perform(post("/api/catalog/meeting").header("Authorization", viewer)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/users").header("Authorization", viewer)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/logs").header("Authorization", viewer)).andExpect(status().isForbidden());

        mvc.perform(put("/api/admin/users/report-user").header("Authorization", admin).contentType(APPLICATION_JSON)
                .content("""
                    {"role":"AUDITOR","enabled":true}
                    """))
            .andExpect(status().isOk());
        mvc.perform(get("/api/admin/me").header("Authorization", viewer)).andExpect(status().isUnauthorized());
        String auditor = login("report-user", "report-password");
        mvc.perform(get("/api/admin/logs").header("Authorization", auditor)
                .param("actor", "admin").param("action", "USER_UPDATE"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].targetId").value("report-user"));
        mvc.perform(get("/api/admin/roles").header("Authorization", auditor)).andExpect(status().isForbidden());
        mvc.perform(put("/api/admin/users/report-user").header("Authorization", admin).contentType(APPLICATION_JSON)
                .content("""
                    {"role":"AUDITOR","enabled":false}
                    """))
            .andExpect(status().isOk());
        mvc.perform(get("/api/admin/logs").header("Authorization", auditor)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/session").contentType(APPLICATION_JSON)
                .content("""
                    {"username":"report-user","password":"report-password"}
                    """))
            .andExpect(status().isUnauthorized());
    }

    private String login(String username, String password) throws Exception {
        String body = json.writeValueAsString(java.util.Map.of("username", username, "password", password));
        String response = mvc.perform(post("/api/session").contentType(APPLICATION_JSON).content(body))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return "Bearer " + json.readTree(response).get("token").asText();
    }
}
