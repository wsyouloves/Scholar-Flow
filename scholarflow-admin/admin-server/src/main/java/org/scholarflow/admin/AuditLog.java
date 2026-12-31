package org.scholarflow.admin;

import java.time.Instant;
import java.util.List;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

@Service
class AuditLog {
    record Entry(long id, Instant createdAt, String actor, String action,
                 String targetType, String targetId, String detail) {}
    record Page(List<Entry> items, long total) {}

    private final JdbcTemplate jdbc;

    AuditLog(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    static String currentActor() {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication == null ? "system" : authentication.getName();
    }

    void record(String action, String targetType, String targetId, String detail) {
        recordAs(currentActor(), action, targetType, targetId, detail);
    }

    void recordAs(String actor, String action, String targetType, String targetId, String detail) {
        jdbc.update("""
            INSERT INTO admin_audit_logs (actor, action, target_type, target_id, detail)
            VALUES (?, ?, ?, ?, ?)
            """, actor, action, targetType, targetId, detail);
    }

    Page list(String actor, String action, int page, int size) {
        String where = " WHERE (? = '' OR actor = ?) AND (? = '' OR action = ?)";
        long total = jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs" + where,
            Long.class, actor, actor, action, action);
        var items = jdbc.query("SELECT * FROM admin_audit_logs" + where + " ORDER BY id DESC LIMIT ? OFFSET ?",
            (r, i) -> new Entry(r.getLong("id"), r.getTimestamp("created_at").toInstant(), r.getString("actor"),
                r.getString("action"), r.getString("target_type"), r.getString("target_id"), r.getString("detail")),
            actor, actor, action, action, size, (page - 1) * size);
        return new Page(items, total);
    }
}
