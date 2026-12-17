const groupService = require('./group.service');

const {
    createGroupSchema,
    updateGroupSchema,
    groupIdSchema,
    groupQuerySchema,
    addMembersSchema,
    memberQuerySchema
} = require('./group.validation');

const {
    successResponse,
    errorResponse
} = require('../../utils/response');

// ========================================
// FORMAT VALIDATION ERRORS
// ========================================

function formatValidationErrors(validation) {

    return validation.error.issues.map(issue => ({
        field: issue.path.join('.'),
        message: issue.message
    }));
}

// ========================================
// CREATE GROUP
// ========================================

async function createGroup(req, res, next) {

    try {

        const validation = createGroupSchema.safeParse(
            req.body
        );

        if (!validation.success) {

            return errorResponse(
                res,
                'Invalid group details',
                'VALIDATION_ERROR',
                400,
                formatValidationErrors(validation)
            );
        }

        const group = await groupService.createGroup(
            validation.data
        );

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Donor group created successfully',
            { group },
            201
        );

    } catch (error) {

        if (error.code === 'DUPLICATE_GROUP') {

            return errorResponse(
                res,
                error.message,
                'DUPLICATE_GROUP',
                409
            );
        }

        next(error);
    }
}

// ========================================
// GET ALL GROUPS
// ========================================

async function getAllGroups(req, res, next) {

    try {

        const validation = groupQuerySchema.safeParse(
            req.query
        );

        if (!validation.success) {

            return errorResponse(
                res,
                'Invalid group filters',
                'VALIDATION_ERROR',
                400,
                formatValidationErrors(validation)
            );
        }

        const result = await groupService.getAllGroups(
            validation.data
        );

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Donor groups retrieved successfully',
            result,
            200
        );

    } catch (error) {

        next(error);
    }
}

// ========================================
// GET GROUP BY ID
// ========================================

async function getGroupById(req, res, next) {

    try {

        const validation = groupIdSchema.safeParse(
            req.params.id
        );

        if (!validation.success) {

            return errorResponse(
                res,
                'Invalid group ID',
                'VALIDATION_ERROR',
                400
            );
        }

        const group = await groupService.getGroupById(
            validation.data
        );

        if (!group) {

            return errorResponse(
                res,
                'Donor group not found',
                'GROUP_NOT_FOUND',
                404
            );
        }

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Donor group retrieved successfully',
            { group },
            200
        );

    } catch (error) {

        next(error);
    }
}

// ========================================
// UPDATE GROUP
// ========================================

async function updateGroup(req, res, next) {

    try {

        const idValidation = groupIdSchema.safeParse(
            req.params.id
        );

        if (!idValidation.success) {

            return errorResponse(
                res,
                'Invalid group ID',
                'VALIDATION_ERROR',
                400
            );
        }

        const bodyValidation = updateGroupSchema.safeParse(
            req.body
        );

        if (!bodyValidation.success) {

            return errorResponse(
                res,
                'Invalid group details',
                'VALIDATION_ERROR',
                400,
                formatValidationErrors(bodyValidation)
            );
        }

        const group = await groupService.updateGroup(
            idValidation.data,
            bodyValidation.data
        );

        if (!group) {

            return errorResponse(
                res,
                'Donor group not found',
                'GROUP_NOT_FOUND',
                404
            );
        }

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Donor group updated successfully',
            { group },
            200
        );

    } catch (error) {

        if (error.code === 'DUPLICATE_GROUP') {

            return errorResponse(
                res,
                error.message,
                'DUPLICATE_GROUP',
                409
            );
        }

        next(error);
    }
}

// ========================================
// ADD GROUP MEMBERS
// ========================================

async function addGroupMembers(req, res, next) {

    try {

        const idValidation = groupIdSchema.safeParse(
            req.params.id
        );

        if (!idValidation.success) {

            return errorResponse(
                res,
                'Invalid group ID',
                'VALIDATION_ERROR',
                400
            );
        }

        const bodyValidation = addMembersSchema.safeParse(
            req.body
        );

        if (!bodyValidation.success) {

            return errorResponse(
                res,
                'Invalid donor selection',
                'VALIDATION_ERROR',
                400,
                formatValidationErrors(bodyValidation)
            );
        }

        const result = await groupService.addGroupMembers(
            idValidation.data,
            bodyValidation.data.donor_ids
        );

        if (!result) {

            return errorResponse(
                res,
                'Donor group not found',
                'GROUP_NOT_FOUND',
                404
            );
        }

        const message = result.added_count > 0
            ? 'Donors added to group successfully'
            : 'Selected donors are already group members';

        const statusCode = result.added_count > 0
            ? 201
            : 200;

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            message,
            result,
            statusCode
        );

    } catch (error) {

        if (error.code === 'DONOR_NOT_FOUND') {

            return errorResponse(
                res,
                error.message,
                'DONOR_NOT_FOUND',
                404,
                [
                    {
                        field: 'donor_ids',
                        message: 'One or more donors do not exist',
                        donor_ids: error.missingDonorIds || []
                    }
                ]
            );
        }

        next(error);
    }
}

// ========================================
// GET GROUP MEMBERS
// ========================================

async function getGroupMembers(req, res, next) {

    try {

        const idValidation = groupIdSchema.safeParse(
            req.params.id
        );

        if (!idValidation.success) {

            return errorResponse(
                res,
                'Invalid group ID',
                'VALIDATION_ERROR',
                400
            );
        }

        const queryValidation = memberQuerySchema.safeParse(
            req.query
        );

        if (!queryValidation.success) {

            return errorResponse(
                res,
                'Invalid member filters',
                'VALIDATION_ERROR',
                400,
                formatValidationErrors(queryValidation)
            );
        }

        const result = await groupService.getGroupMembers(
            idValidation.data,
            queryValidation.data
        );

        if (!result) {

            return errorResponse(
                res,
                'Donor group not found',
                'GROUP_NOT_FOUND',
                404
            );
        }

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Group members retrieved successfully',
            result,
            200
        );

    } catch (error) {

        next(error);
    }
}

// ========================================
// REMOVE GROUP MEMBER
// ========================================

async function removeGroupMember(req, res, next) {

    try {

        const groupValidation = groupIdSchema.safeParse(
            req.params.id
        );

        const donorValidation = groupIdSchema.safeParse(
            req.params.donorId
        );

        if (!groupValidation.success) {

            return errorResponse(
                res,
                'Invalid group ID',
                'VALIDATION_ERROR',
                400
            );
        }

        if (!donorValidation.success) {

            return errorResponse(
                res,
                'Invalid donor ID',
                'VALIDATION_ERROR',
                400
            );
        }

        const result = await groupService.removeGroupMember(
            groupValidation.data,
            donorValidation.data
        );

        if (!result) {

            return errorResponse(
                res,
                'Donor group not found',
                'GROUP_NOT_FOUND',
                404
            );
        }

        const message = result.removed
            ? 'Donor removed from group successfully'
            : 'Donor is not a member of this group';

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            message,
            result,
            200
        );

    } catch (error) {

        if (error.code === 'DONOR_NOT_FOUND') {

            return errorResponse(
                res,
                error.message,
                'DONOR_NOT_FOUND',
                404
            );
        }

        next(error);
    }
}

// ========================================
// EXPORT GROUP CONTROLLERS
// ========================================

module.exports = {
    createGroup,
    getAllGroups,
    getGroupById,
    updateGroup,
    addGroupMembers,
    getGroupMembers,
    removeGroupMember
};