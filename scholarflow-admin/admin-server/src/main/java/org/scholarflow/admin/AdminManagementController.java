package org.scholarflow.admin;

import java.security.Principal;
import java.util.Arrays;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin")
class AdminManagementController {
    private final AdminAccounts accounts;
    private final AuditLog audit;

    AdminManagementController(AdminAccounts accounts, AuditLog audit) {
        this.accounts = accounts;
        this.audit = audit;
    }

    record Profile(String username, AdminAccounts.Role role, List<String> permissions) {}
    record RoleView(String code, String label, List<String> permissions) {}
    record NewUser(@NotBlank @Pattern(regexp = "[A-Za-z0-9_.-]{3,64}") String username,
                   @NotBlank String password, @NotNull AdminAccounts.Role role) {}
    record UserUpdate(@NotNull AdminAccounts.Role role, @NotNull Boolean enabled, String password) {}

    @GetMapping("/me")
    Profile me(Principal principal) {
        var account = accounts.find(principal.getName());
        return new Profile(account.username(), account.role(), account.role().permissions);
    }

    @GetMapping("/roles")
    List<RoleView> roles() {
        return Arrays.stream(AdminAccounts.Role.values())
            .map(role -> new RoleView(role.name(), role.label, role.permissions)).toList();
    }

    @GetMapping("/users")
    AdminAccounts.Page users(@RequestParam(defaultValue = "") @Size(max = 64) String query,
                             @RequestParam(defaultValue = "1") @Min(1) @Max(1000000) int page,
                             @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return accounts.list(query, page, size);
    }

    @PostMapping("/users")
    @ResponseStatus(HttpStatus.CREATED)
    AdminAccounts.View create(@Valid @RequestBody NewUser input) {
        return accounts.create(input.username(), input.password(), input.role());
    }

    @PutMapping("/users/{username}")
    AdminAccounts.View update(@PathVariable String username, @Valid @RequestBody UserUpdate input) {
        return accounts.update(username, input.role(), input.enabled(), input.password());
    }

    @GetMapping("/logs")
    AuditLog.Page logs(@RequestParam(defaultValue = "") @Size(max = 64) String actor,
                       @RequestParam(defaultValue = "") @Size(max = 32) String action,
                       @RequestParam(defaultValue = "1") @Min(1) @Max(1000000) int page,
                       @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return audit.list(AdminAccounts.normalize(actor), action, page, size);
    }
}
