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