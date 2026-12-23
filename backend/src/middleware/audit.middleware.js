const {
    recordAuditLog
} = require('../modules/audit/audit.service');

const mutationMethods = new Set([
    'POST',
    'PUT',
    'PATCH',
    'DELETE'
]);

const auditRoutes = [
    ['POST', /^\/api\/donors$/, 'CREATE_DONOR', 'DONOR'],
    ['PUT', /^\/api\/donors\/(\d+)$/, 'UPDATE_DONOR', 'DONOR'],
    ['PATCH', /^\/api\/donors\/(\d+)\/status$/, 'CHANGE_DONOR_STATUS', 'DONOR'],
    ['PATCH', /^\/api\/donors\/(\d+)\/consent$/, 'CHANGE_DONOR_CONSENT', 'DONOR'],

    ['POST', /^\/api\/groups$/, 'CREATE_GROUP', 'GROUP'],
    ['PUT', /^\/api\/groups\/(\d+)$/, 'UPDATE_GROUP', 'GROUP'],
    ['POST', /^\/api\/groups\/(\d+)\/members$/, 'ADD_GROUP_MEMBERS', 'GROUP'],
    ['DELETE', /^\/api\/groups\/(\d+)\/members\/\d+$/, 'REMOVE_GROUP_MEMBER', 'GROUP'],

    ['POST', /^\/api\/campaigns$/, 'CREATE_CAMPAIGN', 'CAMPAIGN'],
    ['PUT', /^\/api\/campaigns\/(\d+)$/, 'UPDATE_CAMPAIGN', 'CAMPAIGN'],
    ['PATCH', /^\/api\/campaigns\/(\d+)\/status$/, 'CHANGE_CAMPAIGN_STATUS', 'CAMPAIGN'],

    ['POST', /^\/api\/auth\/logout$/, 'LOGOUT', 'AUTH']
];

function auditMiddleware(req, res, next) {

    if (!mutationMethods.has(req.method)) {
        return next();
    }

    const path = req.originalUrl
        .split('?')[0]
        .replace(/\/+$/, '')
        .toLowerCase();

    for (const [
        method,
        pattern,
        action,
        resourceType
    ] of auditRoutes) {

        if (method !== req.method) {
            continue;
        }

        const match = path.match(pattern);

        if (!match) {
            continue;
        }

        res.once('finish', () => {

            if (
                !req.admin ||
                res.statusCode < 200 ||
                res.statusCode >= 300
            ) {
                return;
            }

            const resourceId = match[1]
                ? Number(match[1])
                : null;

            recordAuditLog({
                adminId: req.admin.admin_id,
                action,
                resourceType,
                resourceId,
                requestMethod: req.method,
                responseStatus: res.statusCode
            }).catch(error => {
                console.error(
                    'Audit logging failed:',
                    error.code || error.name
                );
            });

        });

        break;
    }

    return next();
}

module.exports = {
    auditMiddleware
};