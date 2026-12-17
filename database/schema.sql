-- ============================================
-- DONORCONNECT DATABASE SCHEMA
-- Developer: Bareeq Qayoom
-- Database: MySQL 8.0
-- ============================================

CREATE DATABASE IF NOT EXISTS donorconnect
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE donorconnect;

-- ============================================
-- 1. ADMINISTRATORS
-- ============================================

CREATE TABLE IF NOT EXISTS admins (
    admin_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,

    role ENUM('ADMIN', 'STAFF')
        NOT NULL DEFAULT 'ADMIN',

    status ENUM('ACTIVE', 'INACTIVE')
        NOT NULL DEFAULT 'ACTIVE',

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP
);

-- ============================================
-- 2. DONORS / CONTACTS
-- ============================================

CREATE TABLE IF NOT EXISTS donors (
    donor_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    mobile VARCHAR(20) NOT NULL UNIQUE,
    email VARCHAR(150),

    category VARCHAR(50) DEFAULT 'GENERAL',

    consent_status ENUM(
        'PENDING',
        'OPTED_IN',
        'OPTED_OUT'
    ) NOT NULL DEFAULT 'PENDING',

    consent_recorded_at DATETIME,
    consent_source VARCHAR(150),
    opted_out_at DATETIME,

    status ENUM('ACTIVE', 'INACTIVE')
        NOT NULL DEFAULT 'ACTIVE',

    notes TEXT,

    created_by INT UNSIGNED,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (created_by)
        REFERENCES admins(admin_id)
        ON DELETE SET NULL,

    INDEX idx_donor_name (full_name),
    INDEX idx_donor_category (category),
    INDEX idx_donor_consent (consent_status)
);

-- ============================================
-- 3. DONOR GROUPS
-- ============================================

CREATE TABLE IF NOT EXISTS donor_groups (
    group_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    group_name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 4. DONOR GROUP MEMBERS
-- ============================================

CREATE TABLE IF NOT EXISTS donor_group_members (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    group_id INT UNSIGNED NOT NULL,
    donor_id INT UNSIGNED NOT NULL,

    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (group_id)
        REFERENCES donor_groups(group_id)
        ON DELETE CASCADE,

    FOREIGN KEY (donor_id)
        REFERENCES donors(donor_id)
        ON DELETE CASCADE,

    UNIQUE KEY unique_group_member (
        group_id,
        donor_id
    )
);

-- ============================================
-- 5. CAMPAIGNS
-- ============================================

CREATE TABLE IF NOT EXISTS campaigns (
    campaign_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    title VARCHAR(150) NOT NULL,
    description TEXT,

    campaign_type ENUM(
        'FESTIVAL',
        'SPECIAL_OCCASION',
        'GENERAL_SUPPORT',
        'OTHER'
    ) NOT NULL DEFAULT 'GENERAL_SUPPORT',

    start_date DATE NOT NULL,
    end_date DATE NOT NULL,

    status ENUM(
        'DRAFT',
        'ACTIVE',
        'COMPLETED',
        'CANCELLED'
    ) NOT NULL DEFAULT 'DRAFT',

    donation_info_url VARCHAR(2048),

    created_by INT UNSIGNED NOT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (created_by)
        REFERENCES admins(admin_id),

    CONSTRAINT chk_campaign_dates
        CHECK (end_date >= start_date),

    INDEX idx_campaign_status (status),
    INDEX idx_campaign_dates (start_date, end_date)
);

-- ============================================
-- 6. MESSAGE TEMPLATES
-- ============================================

CREATE TABLE IF NOT EXISTS message_templates (
    template_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    template_name VARCHAR(150) NOT NULL,
    message_body TEXT NOT NULL,

    language VARCHAR(20) NOT NULL DEFAULT 'en',

    approval_status ENUM(
        'DRAFT',
        'PENDING',
        'APPROVED',
        'REJECTED'
    ) NOT NULL DEFAULT 'DRAFT',

    external_template_name VARCHAR(150),

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY unique_template_language (
        template_name,
        language
    )
);

-- ============================================
-- 7. SCHEDULED MESSAGES
-- ============================================

CREATE TABLE IF NOT EXISTS scheduled_messages (
    schedule_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    campaign_id INT UNSIGNED NOT NULL,
    template_id INT UNSIGNED NOT NULL,
    recipient_group_id INT UNSIGNED NOT NULL,

    scheduled_at DATETIME NOT NULL,

    status ENUM(
        'PENDING',
        'PROCESSING',
        'COMPLETED',
        'CANCELLED',
        'FAILED'
    ) NOT NULL DEFAULT 'PENDING',

    created_by INT UNSIGNED NOT NULL,

    executed_at DATETIME,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (campaign_id)
        REFERENCES campaigns(campaign_id),

    FOREIGN KEY (template_id)
        REFERENCES message_templates(template_id),

    FOREIGN KEY (recipient_group_id)
        REFERENCES donor_groups(group_id),

    FOREIGN KEY (created_by)
        REFERENCES admins(admin_id),

    INDEX idx_schedule_execution (
        status,
        scheduled_at
    )
);

-- ============================================
-- 8. COMMUNICATION LOGS
-- ============================================

CREATE TABLE IF NOT EXISTS communication_logs (
    log_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    campaign_id INT UNSIGNED NOT NULL,
    donor_id INT UNSIGNED NOT NULL,
    template_id INT UNSIGNED NOT NULL,
    schedule_id INT UNSIGNED,

    whatsapp_message_id VARCHAR(255) UNIQUE,

    execution_key VARCHAR(150) NOT NULL UNIQUE,

    status ENUM(
        'PENDING',
        'PROCESSING',
        'SENT',
        'DELIVERED',
        'READ',
        'FAILED',
        'SKIPPED'
    ) NOT NULL DEFAULT 'PENDING',

    sent_at DATETIME,
    delivered_at DATETIME,
    read_at DATETIME,

    error_message TEXT,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (campaign_id)
        REFERENCES campaigns(campaign_id),

    FOREIGN KEY (donor_id)
        REFERENCES donors(donor_id),

    FOREIGN KEY (template_id)
        REFERENCES message_templates(template_id),

    FOREIGN KEY (schedule_id)
        REFERENCES scheduled_messages(schedule_id),

    UNIQUE KEY unique_scheduled_recipient (
        schedule_id,
        donor_id
    ),

    INDEX idx_log_status (status),
    INDEX idx_log_campaign (campaign_id),
    INDEX idx_log_donor (donor_id),
    INDEX idx_log_sent_at (sent_at)
);

-- ============================================
-- 9. CAMPAIGN LINK VISITS
-- ============================================

CREATE TABLE IF NOT EXISTS campaign_link_visits (
    visit_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    campaign_id INT UNSIGNED NOT NULL,

    visited_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    source VARCHAR(50) DEFAULT 'UNKNOWN',

    FOREIGN KEY (campaign_id)
        REFERENCES campaigns(campaign_id),

    INDEX idx_campaign_visits (
        campaign_id,
        visited_at
    )
);

-- ============================================
-- 10. DONOR FOLLOW-UPS (OPTIONAL MODULE)
-- ============================================

CREATE TABLE IF NOT EXISTS follow_ups (
    follow_up_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    donor_id INT UNSIGNED NOT NULL,

    enquiry TEXT NOT NULL,

    assigned_to INT UNSIGNED,

    due_date DATE,

    status ENUM(
        'PENDING',
        'CONTACTED',
        'RESOLVED'
    ) NOT NULL DEFAULT 'PENDING',

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (donor_id)
        REFERENCES donors(donor_id),

    FOREIGN KEY (assigned_to)
        REFERENCES admins(admin_id)
        ON DELETE SET NULL,

    INDEX idx_followup_status (status),
    INDEX idx_followup_due_date (due_date)
);

-- ============================================
-- END OF DATABASE SCHEMA
-- ============================================
-- JWT token revocation
USE donorconnect;

CREATE TABLE IF NOT EXISTS revoked_tokens (

    revocation_id BIGINT UNSIGNED
        AUTO_INCREMENT PRIMARY KEY,

    token_hash CHAR(64)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL UNIQUE,

    admin_id INT UNSIGNED NOT NULL,

    expires_at DATETIME NOT NULL,

    revoked_at TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_revoked_tokens_admin
        FOREIGN KEY (admin_id)
        REFERENCES admins(admin_id)
        ON DELETE CASCADE,

    INDEX idx_revoked_tokens_expiry (expires_at),

    INDEX idx_revoked_tokens_admin (admin_id)

) ENGINE=InnoDB;

-- Administrator audit logs
USE donorconnect;

CREATE TABLE IF NOT EXISTS admin_audit_logs (

    audit_id BIGINT UNSIGNED
        AUTO_INCREMENT PRIMARY KEY,

    admin_id INT UNSIGNED NULL,

    action VARCHAR(100) NOT NULL,

    resource_type VARCHAR(50) NOT NULL,

    resource_id INT UNSIGNED NULL,

    request_method VARCHAR(10) NOT NULL,

    response_status SMALLINT UNSIGNED NOT NULL,

    created_at TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_audit_admin
        FOREIGN KEY (admin_id)
        REFERENCES admins(admin_id)
        ON DELETE SET NULL,

    INDEX idx_audit_admin (admin_id),

    INDEX idx_audit_action (action),

    INDEX idx_audit_created_at (created_at),

    INDEX idx_audit_resource (
        resource_type,
        resource_id
    )

) ENGINE=InnoDB;
