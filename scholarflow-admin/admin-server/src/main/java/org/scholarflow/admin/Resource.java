package org.scholarflow.admin;

import com.baomidou.mybatisplus.annotation.*;
import jakarta.validation.constraints.*;

@TableName("resources")
public class Resource {
    @TableId(type = IdType.AUTO)
    public Long id;
    public String kind;
    @Positive @Max(999999999)
    public Long legacyId;
    @NotBlank @Size(max = 255)
    public String title;
    @Size(max = 255)
    public String shortTitle;
    @NotBlank @Pattern(regexp = "A|B|C|None")
    public String ccfLevel;
    @Size(max = 120)
    public String category;
    @Size(max = 12000)
    public String keywords;
    @Size(max = 12000)
    public String description;
    @Size(max = 12000)
    public String introduction;
    @Size(max = 1024) @Pattern(regexp = "(?i)https?://\\S+|")
    public String officialUrl;
    @Size(max = 255)
    public String location;
    @Size(max = 80)
    public String deadline;
    @Size(max = 12000)
    public String deadlineNote;
    @Size(max = 255)
    public String publisher;
    @Size(max = 80)
    public String impactFactor;
    @Pattern(regexp = "[0-9]{4}-[0-9]{3}[0-9Xx]|")
    public String issn;
    @Size(max = 1024) @Pattern(regexp = "(?i)https?://\\S+|")
    public String submissionUrl;
}
