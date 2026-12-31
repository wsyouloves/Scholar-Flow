package org.scholarflow.admin;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class AdminAccounts {
    enum Role {
        ADMIN("管理员", "CATALOG_READ", "CATALOG_WRITE", "USER_MANAGE", "AUDIT_READ", "INDEX_REBUILD"),
        EDITOR("资源编辑员", "CATALOG_READ", "CATALOG_WRITE"),
        AUDITOR("审计员", "CATALOG_READ", "AUDIT_READ"),
        VIEWER("只读用户", "CATALOG_READ");

        final String label;
        final List<String> permissions;

        Role(String label, String... permissions) {
            this.label = label;
            this.permissions = List.of(permissions);
        }
    }

    record Account(String username, String passwordHash, Role role, boolean enabled, long version, boolean bootstrap) {
        View view() {
            return new View(username, role, enabled, bootstrap);
        }
    }

    record View(String username, Role role, boolean enabled, boolean bootstrap) {}
    record Page(List<View> items, long total) {}

    private static final RowMapper<Account> ACCOUNT = (r, i) -> new Account(
        r.getString("username"), r.getString("password_hash"), Role.valueOf(r.getString("role")),
        r.getBoolean("enabled"), r.getLong("session_version"), false);

    private final JdbcTemplate jdbc;
    private final AuditLog audit;
    private final Account bootstrap;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(12);

    AdminAccounts(JdbcTemplate jdbc, AuditLog audit, @Value("${ADMIN_USERNAME:admin}") String username,
                  @Value("${ADMIN_PASSWORD_HASH}") String passwordHash) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.bootstrap = new Account(normalize(username), passwordHash, Role.ADMIN, true, 0, true);
    }

    Account find(String name) {
        String username = normalize(name);
        if (bootstrap.username.equals(username)) return bootstrap;
        return jdbc.query("SELECT * FROM admin_accounts WHERE username = ?", ACCOUNT, username)
            .stream().findFirst().orElse(null);
    }

    Page list(String query, int page, int size) {
        String filter = "%" + normalize(query) + "%";
        boolean includeBootstrap = bootstrap.username.contains(normalize(query));
        int offset = (page - 1) * size;
        long managed = jdbc.queryForObject(
            "SELECT COUNT(*) FROM admin_accounts WHERE username LIKE ? AND username <> ?",
            Long.class, filter, bootstrap.username);
        var items = new java.util.ArrayList<View>();
        if (includeBootstrap && page == 1) items.add(bootstrap.view());
        int limit = size - items.size();
        if (limit > 0) {
            int managedOffset = Math.max(0, offset - (includeBootstrap ? 1 : 0));
            jdbc.query("SELECT * FROM admin_accounts WHERE username LIKE ? AND username <> ? ORDER BY username LIMIT ? OFFSET ?",
                ACCOUNT, filter, bootstrap.username, limit, managedOffset).stream().map(Account::view).forEach(items::add);
        }
        return new Page(items, managed + (includeBootstrap ? 1 : 0));
    }

    @Transactional
    View create(String name, String password, Role role) {
        String username = normalize(name);
        if (username.equals(bootstrap.username)) throw conflict("账号已存在");
        String hash = encode(password);
        try {
            jdbc.update("INSERT INTO admin_accounts (username, password_hash, role, enabled) VALUES (?, ?, ?, ?)",
                username, hash, role.name(), true);
        } catch (DuplicateKeyException exception) {
            throw conflict("账号已存在");
        }
        audit.record("USER_CREATE", "account", username, role.name());
        return new View(username, role, true, false);
    }

    @Transactional
    View update(String name, Role role, boolean enabled, String password) {
        String username = normalize(name);
        if (username.equals(bootstrap.username)) throw conflict("内置管理员由启动配置管理");
        var accounts = jdbc.query("SELECT * FROM admin_accounts WHERE username = ? FOR UPDATE", ACCOUNT, username);
        if (accounts.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "账号不存在");
        Account current = accounts.get(0);
        boolean reset = password != null && !password.isEmpty();
        if (current.role == role && current.enabled == enabled && !reset) return current.view();
        if (username.equals(AuditLog.currentActor()) && (!enabled || role != Role.ADMIN)) {
            throw conflict("不能停用或降级当前账号");
        }
        String hash = reset ? encode(password) : current.passwordHash;
        jdbc.update("""
            UPDATE admin_accounts SET password_hash = ?, role = ?, enabled = ?, session_version = session_version + 1
            WHERE username = ?
            """, hash, role.name(), enabled, username);
        audit.record("USER_UPDATE", "account", username,
            current.role + " → " + role + "，启用：" + enabled + (reset ? "，重置密码" : ""));
        return new View(username, role, enabled, false);
    }

    private String encode(String password) {
        if (password == null || password.isBlank() || password.length() < 8
                || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "密码至少 8 个字符且不可超过 72 字节");
        }
        return encoder.encode(password);
    }

    static String normalize(String username) {
        return username.strip().toLowerCase(Locale.ROOT);
    }

    private static ResponseStatusException conflict(String reason) {
        return new ResponseStatusException(HttpStatus.CONFLICT, reason);
    }
}
