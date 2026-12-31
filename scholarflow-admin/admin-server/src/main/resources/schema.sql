CREATE TABLE IF NOT EXISTS resources (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kind VARCHAR(12) NOT NULL,
  legacy_id BIGINT,
  title VARCHAR(255) NOT NULL,
  short_title VARCHAR(255),
  ccf_level VARCHAR(8) NOT NULL,
  category VARCHAR(120),
  keywords TEXT,
  description TEXT,
  introduction TEXT,
  official_url VARCHAR(1024),
  location VARCHAR(255),
  deadline VARCHAR(80),
  deadline_note TEXT,
  publisher VARCHAR(255),
  impact_factor VARCHAR(80),
  issn VARCHAR(9),
  submission_url VARCHAR(1024),
  UNIQUE KEY uq_resource_title (kind, title),
  UNIQUE KEY uq_resource_legacy (kind, legacy_id),
  KEY idx_resource_filters (kind, ccf_level, category)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS catalog_index_jobs (
  resource_id BIGINT NOT NULL PRIMARY KEY,
  kind VARCHAR(12) NOT NULL,
  public_id BIGINT NOT NULL,
  revision BIGINT NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  available_at TIMESTAMP(3) NOT NULL,
  lease_until TIMESTAMP(3) NULL,
  lease_token VARCHAR(36),
  KEY idx_index_jobs_ready (available_at, lease_until)
);

CREATE TABLE IF NOT EXISTS admin_accounts (
  username VARCHAR(64) NOT NULL PRIMARY KEY,
  password_hash VARCHAR(100) NOT NULL,
  role VARCHAR(16) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  session_version BIGINT NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actor VARCHAR(64) NOT NULL,
  action VARCHAR(32) NOT NULL,
  target_type VARCHAR(32) NOT NULL,
  target_id VARCHAR(64),
  detail VARCHAR(512),
  KEY idx_audit_actor (actor, id),
  KEY idx_audit_action (action, id)
);
