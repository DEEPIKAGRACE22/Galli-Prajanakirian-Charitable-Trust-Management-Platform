const crypto = require('node:crypto');

const { pool } = require('../../config/database');


// Generate a secure SHA-256 hash of a JWT

function hashToken(token) {

    if (typeof token !== 'string' || !token.trim()) {

        throw new Error('A valid token is required');

    }

    return crypto
        .createHash('sha256')
        .update(token)
        .digest('hex');

}


// Check whether a token has been revoked

async function isTokenRevoked(token) {

    const tokenHash = hashToken(token);

    const [rows] = await pool.execute(

        `SELECT revocation_id
         FROM revoked_tokens
         WHERE token_hash = ?
         AND expires_at > UTC_TIMESTAMP()
         LIMIT 1`,

        [tokenHash]

    );

    return rows.length > 0;

}


// Revoke a verified authentication token

async function revokeToken(token, adminId, expiresAt) {

    if (
        !Number.isInteger(adminId) ||
        adminId <= 0 ||
        adminId > 4294967295
    ) {

        throw new Error('Invalid administrator ID');

    }

    if (
        !Number.isSafeInteger(expiresAt) ||
        expiresAt <= 0
    ) {

        throw new Error('Invalid token expiration');

    }

    const expiryDate = new Date(expiresAt * 1000);

    if (Number.isNaN(expiryDate.getTime())) {

        throw new Error('Invalid token expiration date');

    }

    if (expiryDate.getTime() <= Date.now()) {

        return false;

    }

    const tokenHash = hashToken(token);

    const formattedExpiry = expiryDate
        .toISOString()
        .slice(0, 19)
        .replace('T', ' ');

    await pool.execute(

        `INSERT INTO revoked_tokens (
            token_hash,
            admin_id,
            expires_at
        )
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE
            token_hash = revoked_tokens.token_hash`,

        [
            tokenHash,
            adminId,
            formattedExpiry
        ]

    );

    return true;

}


// Remove expired revocation records

async function cleanupExpiredTokens() {

    const [result] = await pool.execute(

        `DELETE FROM revoked_tokens
         WHERE expires_at <= UTC_TIMESTAMP()`

    );

    return result.affectedRows;

}


// Export token security functions

module.exports = {

    hashToken,

    isTokenRevoked,

    revokeToken,

    cleanupExpiredTokens

};