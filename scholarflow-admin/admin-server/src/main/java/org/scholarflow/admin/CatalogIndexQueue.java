package org.scholarflow.admin;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class CatalogIndexQueue {
    private static final long NEW_ID_OFFSET = 1_000_000_000L;
    private final JdbcTemplate jdbc;
    private final ResourceMapper resources;

    CatalogIndexQueue(JdbcTemplate jdbc, ResourceMapper resources) {
        this.jdbc = jdbc;
        this.resources = resources;
    }

    record Claim(long resourceId, long revision, String leaseToken, String kind, long publicId, Resource resource) {}

    void enqueue(Resource resource) {
        long publicId = resource.legacyId == null ? NEW_ID_OFFSET + resource.id : resource.legacyId;
        jdbc.update("""
            INSERT INTO catalog_index_jobs (resource_id, kind, public_id, revision, available_at)
            VALUES (?, ?, ?, 1, ?)
            ON DUPLICATE KEY UPDATE revision = revision + 1, attempts = 0, available_at = VALUES(available_at)
            """, resource.id, resource.kind, publicId, Timestamp.from(Instant.now()));
    }

    @Transactional
    Claim claim() {
        Instant now = Instant.now();
        Timestamp current = Timestamp.from(now);
        var ready = jdbc.queryForList("""
            SELECT resource_id, kind, public_id, revision FROM catalog_index_jobs
            WHERE available_at <= ? AND (lease_until IS NULL OR lease_until <= ?)
            ORDER BY available_at, resource_id LIMIT 1 FOR UPDATE
            """, current, current);
        if (ready.isEmpty()) return null;
        Map<String, Object> row = ready.get(0);
        long resourceId = number(row, "resource_id");
        String token = UUID.randomUUID().toString();
        jdbc.update("UPDATE catalog_index_jobs SET lease_token = ?, lease_until = ? WHERE resource_id = ?",
            token, Timestamp.from(now.plusSeconds(300)), resourceId);
        return new Claim(resourceId, number(row, "revision"), token, (String) row.get("kind"),
            number(row, "public_id"), resources.selectById(resourceId));
    }

    @Transactional
    boolean finish(long resourceId, long revision, String token, boolean success) {
        var rows = jdbc.queryForList("""
            SELECT revision, attempts FROM catalog_index_jobs
            WHERE resource_id = ? AND lease_token = ? FOR UPDATE
            """, resourceId, token);
        if (rows.isEmpty()) return false;
        var row = rows.get(0);
        if (number(row, "revision") != revision) {
            jdbc.update("UPDATE catalog_index_jobs SET lease_token = NULL, lease_until = NULL WHERE resource_id = ?",
                resourceId);
        } else if (success) {
            jdbc.update("DELETE FROM catalog_index_jobs WHERE resource_id = ?", resourceId);
        } else {
            int attempts = (int) Math.min(20, number(row, "attempts") + 1);
            long delay = Math.min(900, 15L << Math.min(attempts, 6));
            jdbc.update("""
                UPDATE catalog_index_jobs SET attempts = ?, available_at = ?, lease_token = NULL, lease_until = NULL
                WHERE resource_id = ?
                """, attempts, Timestamp.from(Instant.now().plusSeconds(delay)), resourceId);
        }
        return true;
    }

    private static long number(Map<String, Object> row, String key) {
        return ((Number) row.get(key)).longValue();
    }
}
