package org.scholarflow.admin;

import java.util.*;
import java.time.*;
import java.time.format.DateTimeParseException;
import jakarta.validation.Valid;
import jakarta.validation.Validator;
import jakarta.validation.constraints.*;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/catalog")
class CatalogController {
    private final ResourceMapper mapper;
    private final Validator validator;
    private final CatalogIndexQueue indexQueue;
    private final AuditLog audit;

    CatalogController(ResourceMapper mapper, Validator validator, CatalogIndexQueue indexQueue, AuditLog audit) {
        this.mapper = mapper;
        this.validator = validator;
        this.indexQueue = indexQueue;
        this.audit = audit;
    }

    record Page(List<Resource> items, long total) {}
    record Group(String kind, String ccfLevel, long count) {}

    private QueryWrapper<Resource> byKind(String kind) {
        if (!Set.of("meeting", "journal").contains(kind)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "资源类型不存在");
        }
        return new QueryWrapper<Resource>().eq("kind", kind);
    }

    @GetMapping("/{kind}")
    Page list(@PathVariable String kind, @RequestParam(defaultValue = "") @Size(max = 120) String query,
              @RequestParam(defaultValue = "") @Size(max = 120) String category,
              @RequestParam(defaultValue = "") @Pattern(regexp = "A|B|C|None|") String level,
              @RequestParam(defaultValue = "1") @Min(1) @Max(1000000) int page,
              @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        var filters = byKind(kind);
        if (!query.isBlank()) filters.and(w -> w.like("title", query).or().like("short_title", query));
        if (!category.isBlank()) filters.eq("category", category);
        if (!level.isBlank()) filters.eq("ccf_level", level);
        long total = mapper.selectCount(filters);
        filters.orderByDesc("id").last("LIMIT " + size + " OFFSET " + ((long) (page - 1) * size));
        return new Page(mapper.selectList(filters), total);
    }

    @GetMapping("/{kind}/{id}")
    Resource get(@PathVariable String kind, @PathVariable long id) {
        Resource row = mapper.selectOne(byKind(kind).eq("id", id));
        if (row == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "记录不存在");
        return row;
    }

    @PostMapping("/{kind}")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    Resource create(@PathVariable String kind, @Valid @RequestBody Resource input) {
        byKind(kind);
        insert(kind, input);
        audit.record("CATALOG_CREATE", kind, input.id.toString(), input.title);
        return input;
    }

    private void insert(String kind, Resource input) {
        input.id = null;
        input.kind = kind;
        input.title = input.title.strip();
        mapper.insert(input);
        indexQueue.enqueue(input);
    }

    @PutMapping("/{kind}/{id}")
    @Transactional
    Resource update(@PathVariable String kind, @PathVariable long id, @Valid @RequestBody Resource input) {
        Resource existing = mapper.selectOne(byKind(kind).eq("id", id).last("FOR UPDATE"));
        if (existing == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "记录不存在");
        var fields = new UpdateWrapper<Resource>().eq("id", id).eq("kind", kind)
            .set("title", input.title.strip()).set("short_title", input.shortTitle)
            .set("ccf_level", input.ccfLevel).set("category", input.category)
            .set("keywords", input.keywords).set("description", input.description)
            .set("introduction", input.introduction).set("official_url", input.officialUrl)
            .set("location", input.location).set("deadline", input.deadline).set("deadline_note", input.deadlineNote)
            .set("publisher", input.publisher).set("impact_factor", input.impactFactor)
            .set("issn", input.issn).set("submission_url", input.submissionUrl);
        mapper.update(null, fields);
        input.title = input.title.strip();
        input.kind = kind;
        input.id = id;
        input.legacyId = existing.legacyId;
        indexQueue.enqueue(input);
        audit.record("CATALOG_UPDATE", kind, Long.toString(id), input.title);
        return input;
    }

    @DeleteMapping("/{kind}/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void remove(@PathVariable String kind, @PathVariable long id) {
        Resource existing = mapper.selectOne(byKind(kind).eq("id", id).last("FOR UPDATE"));
        if (existing == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "记录不存在");
        }
        mapper.deleteById(id);
        indexQueue.enqueue(existing);
        audit.record("CATALOG_DELETE", kind, Long.toString(id), existing.title);
    }

    record MeetingSummary(long total, long gradeA, long upcoming, long pending) {}

    @GetMapping("/meeting/summary")
    MeetingSummary meetingSummary() {
        List<Resource> meetings = mapper.selectList(byKind("meeting").select("ccf_level", "deadline"));
        ZoneId zone = ZoneId.of("Asia/Shanghai");
        Instant now = Instant.now();
        Instant cutoff = now.atZone(zone).plusDays(30).toInstant();
        long gradeA = 0;
        long upcoming = 0;
        long pending = 0;
        for (Resource meeting : meetings) {
            if ("A".equals(meeting.ccfLevel)) gradeA++;
            Instant deadline = parseDeadline(meeting.deadline, zone);
            if (deadline == null) pending++;
            else if (!deadline.isBefore(now) && !deadline.isAfter(cutoff)) upcoming++;
        }
        return new MeetingSummary(meetings.size(), gradeA, upcoming, pending);
    }

    private Instant parseDeadline(String value, ZoneId zone) {
        if (value == null || value.isBlank()) return null;
        try {
            String date = value.strip();
            if (date.length() == 10) {
                return LocalDate.parse(date).plusDays(1).atStartOfDay(zone).toInstant().minusNanos(1);
            }
            return OffsetDateTime.parse(date).toInstant();
        } catch (DateTimeParseException exception) {
            return null;
        }
    }

    @GetMapping("/stats")
    List<Group> stats() {
        return mapper.selectMaps(new QueryWrapper<Resource>()
            .select("kind", "ccf_level", "COUNT(*) AS amount").groupBy("kind", "ccf_level"))
            .stream().map(row -> new Group((String) row.get("kind"), (String) row.get("ccf_level"),
                ((Number) row.get("amount")).longValue())).toList();
    }

    @PostMapping("/{kind}/import")
    @Transactional
    Map<String, Integer> importRows(@PathVariable String kind, @RequestBody List<Resource> rows) {
        byKind(kind);
        if (rows.isEmpty() || rows.size() > 2000)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "每次导入 1 至 2000 条记录");
        for (int index = 0; index < rows.size(); index++) {
            Resource row = rows.get(index);
            Set<jakarta.validation.ConstraintViolation<Resource>> errors = row == null ? Set.of() : validator.validate(row);
            if (row == null || !errors.isEmpty()) {
                String detail = !errors.isEmpty()
                    ? errors.stream().map(error -> error.getPropertyPath().toString()).sorted()
                        .collect(java.util.stream.Collectors.joining(", ")) : "";
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "第 " + (index + 2) + " 行字段无效 " + detail);
            }
            try {
                insert(kind, row);
            } catch (DuplicateKeyException exception) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "第 " + (index + 2) + " 行标题或原始编号重复");
            }
        }
        audit.record("CATALOG_IMPORT", kind, null, Integer.toString(rows.size()));
        return Map.of("imported", rows.size());
    }

    @GetMapping("/{kind}/export")
    List<Resource> exportRows(@PathVariable String kind) {
        var rows = mapper.selectList(byKind(kind).orderByAsc("id"));
        audit.record("CATALOG_EXPORT", kind, null, Integer.toString(rows.size()));
        return rows;
    }

    @ExceptionHandler(DuplicateKeyException.class)
    ResponseEntity<Map<String, String>> duplicate() {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "标题或原始编号重复"));
    }
}
