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