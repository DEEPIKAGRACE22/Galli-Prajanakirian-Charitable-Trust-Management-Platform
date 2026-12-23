const { z } = require('zod');

// ========================================
// COMMON GROUP FIELDS
// ========================================

const groupFields = {

    group_name: z.string()
        .trim()
        .min(2, 'Group name must contain at least 2 characters')
        .max(100, 'Group name cannot exceed 100 characters'),

    description: z.string()
        .trim()
        .max(2000, 'Description cannot exceed 2000 characters')
        .nullable()
        .optional()

};

// ========================================
// CREATE GROUP VALIDATION
// ========================================

const createGroupSchema = z.object({

    ...groupFields

}).strict();

// ========================================
// UPDATE GROUP VALIDATION
// ========================================

const updateGroupSchema = z.object({

    ...groupFields

})
.partial()
.strict()
.refine(
    data => Object.keys(data).length > 0,
    'Provide at least one field to update'
);

// ========================================
// GROUP ID VALIDATION
// ========================================

const groupIdSchema = z.coerce.number()
    .int()
    .positive()
    .max(4294967295);

// ========================================
// GROUP SEARCH AND PAGINATION
// ========================================

const groupQuerySchema = z.object({

    search: z.string()
        .trim()
        .max(100)
        .optional(),

    page: z.coerce.number()
        .int()
        .min(1)
        .max(1000000)
        .default(1),

    limit: z.coerce.number()
        .int()
        .min(1)
        .max(100)
        .default(20)

}).strict();

// ========================================
// ADD GROUP MEMBERS VALIDATION
// ========================================

const addMembersSchema = z.object({

    donor_ids: z.array(

        z.number()
            .int()
            .positive()
            .max(4294967295)

    )
    .min(1, 'Select at least one donor')
    .max(100, 'Maximum 100 donors per request')
    .transform(ids => [...new Set(ids)])

}).strict();

// ========================================
// GROUP MEMBER FILTERS
// ========================================

const memberQuerySchema = z.object({

    search: z.string()
        .trim()
        .max(150)
        .optional(),

    consent_status: z.enum([
        'PENDING',
        'OPTED_IN',
        'OPTED_OUT'
    ]).optional(),

    status: z.enum([
        'ACTIVE',
        'INACTIVE'
    ]).optional(),

    page: z.coerce.number()
        .int()
        .min(1)
        .max(1000000)
        .default(1),

    limit: z.coerce.number()
        .int()
        .min(1)
        .max(100)
        .default(20)

}).strict();

// ========================================
// EXPORT VALIDATION SCHEMAS
// ========================================

module.exports = {

    createGroupSchema,
    updateGroupSchema,
    groupIdSchema,
    groupQuerySchema,
    addMembersSchema,
    memberQuerySchema

};