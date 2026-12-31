package org.scholarflow.admin;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
class CatalogFeed {
    private final ResourceMapper mapper;
    private final byte[] key;

    CatalogFeed(ResourceMapper mapper, @Value("${CATALOG_FEED_KEY:}") String key) {
        this.mapper = mapper;
        this.key = key.getBytes(StandardCharsets.UTF_8);
    }

    @GetMapping("/internal/catalog/{kind}")
    List<Resource> read(@PathVariable String kind,
                        @RequestHeader(value = "X-Catalog-Key", defaultValue = "") String provided) {
        authorize(provided);
        if (!kind.equals("meeting") && !kind.equals("journal")) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        return mapper.selectList(new QueryWrapper<Resource>().eq("kind", kind).orderByAsc("id"));
    }

    void authorize(String provided) {
        if (key.length < 32 || !MessageDigest.isEqual(key, provided.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
    }
}
