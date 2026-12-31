package org.scholarflow.admin;

import java.util.Map;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
class CatalogIndexController {
    private final CatalogFeed feed;
    private final CatalogIndexQueue queue;
    private final ResourceMapper resources;
    private final AuditLog audit;

    CatalogIndexController(CatalogFeed feed, CatalogIndexQueue queue, ResourceMapper resources, AuditLog audit) {
        this.feed = feed;
        this.queue = queue;
        this.resources = resources;
        this.audit = audit;
    }

    @PostMapping("/internal/catalog/index/claim")
    ResponseEntity<CatalogIndexQueue.Claim> claim(@RequestHeader(value = "X-Catalog-Key", defaultValue = "") String key) {
        feed.authorize(key);
        var job = queue.claim();
        return job == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(job);
    }

    record Result(@Positive long resourceId, @Positive long revision, @NotBlank String leaseToken, boolean success) {}

    @PostMapping("/internal/catalog/index/result")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void finish(@RequestHeader(value = "X-Catalog-Key", defaultValue = "") String key,
                @Valid @RequestBody Result result) {
        feed.authorize(key);
        if (!queue.finish(result.resourceId(), result.revision(), result.leaseToken(), result.success())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "索引任务已被重新领取");
        }
    }

    @PostMapping("/api/catalog/index/rebuild")
    @Transactional
    Map<String, Integer> rebuild() {
        var catalog = resources.selectList(null);
        catalog.forEach(queue::enqueue);
        audit.record("INDEX_REBUILD", "catalog", null, Integer.toString(catalog.size()));
        return Map.of("queued", catalog.size());
    }
}
