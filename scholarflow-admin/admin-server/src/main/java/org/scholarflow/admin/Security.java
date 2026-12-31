package org.scholarflow.admin;

import java.time.Instant;
import java.util.Objects;
import java.util.Map;
import javax.crypto.spec.SecretKeySpec;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.*;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.server.resource.BearerTokenErrors;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import com.nimbusds.jose.jwk.source.ImmutableSecret;

@Configuration
class Security {
    @Bean
    SecurityFilterChain filterChain(HttpSecurity http, AdminAccounts accounts) throws Exception {
        return http.csrf(csrf -> csrf.disable())
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .dispatcherTypeMatchers(jakarta.servlet.DispatcherType.ERROR).permitAll()
                .requestMatchers(HttpMethod.GET, "/internal/catalog/*").permitAll()
                .requestMatchers(HttpMethod.POST, "/internal/catalog/index/claim",
                    "/internal/catalog/index/result", "/api/session").permitAll()
                .requestMatchers("/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/admin/me").authenticated()
                .requestMatchers("/api/admin/users", "/api/admin/users/**", "/api/admin/roles").hasAuthority("USER_MANAGE")
                .requestMatchers(HttpMethod.GET, "/api/admin/logs").hasAuthority("AUDIT_READ")
                .requestMatchers(HttpMethod.POST, "/api/catalog/index/rebuild").hasAuthority("INDEX_REBUILD")
                .requestMatchers(HttpMethod.GET, "/api/catalog/**").hasAuthority("CATALOG_READ")
                .requestMatchers("/api/catalog/**").hasAuthority("CATALOG_WRITE")
                .anyRequest().denyAll())
            .oauth2ResourceServer(oauth -> oauth.jwt(jwt -> {
                var converter = new org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter();
                converter.setJwtGrantedAuthoritiesConverter(token -> {
                    var account = token.getSubject() == null ? null : accounts.find(token.getSubject());
                    Object claim = token.getClaims().get("sv");
                    Long version = claim instanceof Number number ? number.longValue() : null;
                    if (account == null || !account.enabled()
                        || !(Objects.equals(version, account.version()) || (version == null && account.bootstrap()))) {
                        throw new OAuth2AuthenticationException(BearerTokenErrors.invalidToken("Session revoked"));
                    }
                    return account.role().permissions.stream().<org.springframework.security.core.GrantedAuthority>map(SimpleGrantedAuthority::new).toList();
                });
                jwt.jwtAuthenticationConverter(converter);
            })).build();
    }

    @Bean
    SecretKeySpec signingKey(@Value("${ADMIN_JWT_KEY}") String encoded) {
        byte[] key = java.util.Base64.getDecoder().decode(encoded);
        if (key.length < 32) throw new IllegalArgumentException("ADMIN_JWT_KEY requires at least 32 random bytes");
        return new SecretKeySpec(key, "HmacSHA256");
    }

    @Bean
    JwtEncoder encoder(SecretKeySpec key) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(key));
    }

    @Bean
    JwtDecoder decoder(SecretKeySpec key) {
        var decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer("scholarflow-admin"));
        return decoder;
    }

    @Bean
    AuthenticationManager authentication(AdminAccounts accounts) {
        var provider = new DaoAuthenticationProvider(new BCryptPasswordEncoder());
        provider.setUserDetailsService(username -> {
            var account = accounts.find(username);
            if (account == null) throw new UsernameNotFoundException("Account does not exist");
            return User.withUsername(account.username()).password(account.passwordHash())
                .authorities(account.role().permissions.toArray(String[]::new)).disabled(!account.enabled()).build();
        });
        return new ProviderManager(provider);
    }

}

@RestController
class SessionController {
    private final AuthenticationManager authentication;
    private final JwtEncoder encoder;
    private final AdminAccounts accounts;
    private final AuditLog audit;

    SessionController(AuthenticationManager authentication, JwtEncoder encoder, AdminAccounts accounts, AuditLog audit) {
        this.authentication = authentication;
        this.encoder = encoder;
        this.accounts = accounts;
        this.audit = audit;
    }

    record Login(@NotBlank @jakarta.validation.constraints.Size(max = 64) String username,
                 @NotBlank @jakarta.validation.constraints.Size(max = 128) String password) {}

    @PostMapping("/api/session")
    Map<String, String> login(@Valid @RequestBody Login login) {
        var before = accounts.find(login.username());
        try {
            authentication.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(login.username(), login.password()));
        } catch (AuthenticationException exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "用户名或密码错误");
        }
        var account = accounts.find(login.username());
        if (before == null || account == null || !account.enabled() || account.version() != before.version()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "请重新登录");
        }
        audit.recordAs(account.username(), "LOGIN", "account", account.username(), null);
        Instant now = Instant.now();
        var claims = JwtClaimsSet.builder().issuer("scholarflow-admin").subject(account.username()).claim("sv", account.version())
            .issuedAt(now).expiresAt(now.plusSeconds(3600)).build();
        var header = JwsHeader.with(MacAlgorithm.HS256).build();
        return Map.of("token", encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue());
    }
}
