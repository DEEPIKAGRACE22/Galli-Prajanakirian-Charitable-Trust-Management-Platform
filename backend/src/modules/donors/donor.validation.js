const { z } = require('zod');

// ========================================
// MOBILE NUMBER NORMALIZATION
// ========================================

function normalizeMobile(value) {

    let mobile = value.trim()
        .replace(/[\s()-]/g, '');

    // Convert Indian 10-digit numbers to E.164
    if (/^[6-9]\d{9}$/.test(mobile)) {
        mobile = '+91' + mobile;
    }

    return mobile;
}

const mobileSchema = z.string()
    .trim()
    .min(1, 'Mobile number is required')
    .max(40)
    .transform(normalizeMobile)
    .refine(
        value => /^\+[1-9]\d{7,14}$/.test(value),
        'Enter a valid mobile number with country code'
    );

// ========================================
// DONOR FIELDS
// ========================================

const donorFields = {

    full_name: z.string()
        .trim()
        .min(2, 'Name must contain at least 2 characters')
        .max(150),

    mobile: mobileSchema,

    email: z.string()
        .trim()
        .email('Invalid email address')
        .max(150)
        .transform(value => value.toLowerCase())
        .nullable()
        .optional(),

    category: z.string()
        .trim()
        .min(1)
        .max(50)
        .transform(value => value.toUpperCase()),

    notes: z.string()
        .trim()
        .max(2000)
        .nullable()
        .optional()
};

// ========================================
// CREATE DONOR VALIDATION
// ========================================

const createDonorSchema = z.object({

    ...donorFields,

    category: donorFields.category.default('GENERAL')

}).strict();

// ========================================
// UPDATE DONOR VALIDATION
// ========================================

const updateDonorSchema = z.object({

    ...donorFields

}).partial().strict().refine(
    data => Object.keys(data).length > 0,
    'Provide at least one field to update'
);

// ========================================
// DONOR ID VALIDATION
// ========================================

const donorIdSchema = z.coerce.number()
    .int()
    .positive()
    .max(4294967295);

// ========================================
// DONOR STATUS VALIDATION
// ========================================

const donorStatusSchema = z.object({

    status: z.enum([
        'ACTIVE',
        'INACTIVE'
    ])

}).strict();

// ========================================
// DONOR LIST AND FILTER VALIDATION
// ========================================

const donorQuerySchema = z.object({

    search: z.string()
        .trim()
        .max(150)
        .optional(),

    category: z.string()
        .trim()
        .min(1)
        .max(50)
        .transform(value => value.toUpperCase())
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
    createDonorSchema,
    updateDonorSchema,
    donorIdSchema,
    donorStatusSchema,
    donorQuerySchema
};
const donorConsentSchema = require('zod').z.object({
    consent_status: require('zod').z.enum([
        'OPTED_IN',
        'OPTED_OUT'
    ]),

    consent_source: require('zod').z.string()
        .trim()
        .min(5)
        .max(150)
        .optional(),

    reconfirm_consent: require('zod').z.boolean()
        .optional()

}).strict().superRefine((data, ctx) => {

    if (
        data.consent_status === 'OPTED_IN' &&
        !data.consent_source
    ) {
        ctx.addIssue({
            code: 'custom',
            path: ['consent_source'],
            message: 'Consent evidence is required for opt-in'
        });
    }

    if (
        data.consent_status === 'OPTED_OUT' &&
        data.reconfirm_consent !== undefined
    ) {
        ctx.addIssue({
            code: 'custom',
            path: ['reconfirm_consent'],
            message: 'Reconfirmation applies only to opt-in'
        });
    }

});

module.exports.donorConsentSchema = donorConsentSchema;
