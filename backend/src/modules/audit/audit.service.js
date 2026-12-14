const { pool } = require('../../config/database');

async function recordAuditLog({
    adminId,
    action,
    resourceType,
    resourceId,
    requestMethod,
    responseStatus
}) {

    const [result] = await pool.execute(
        `INSERT INTO admin_audit_logs (
            admin_id,
            action,
            resource_type,
            resource_id,
            request_method,
            response_status
        )
        VALUES (?, ?, ?, ?, ?, ?)`,
        [
            adminId ?? null,
            action,
            resourceType,
            resourceId ?? null,
            requestMethod,
            responseStatus
        ]
    );

    return result.insertId;
}

module.exports = {
    recordAuditLog
};