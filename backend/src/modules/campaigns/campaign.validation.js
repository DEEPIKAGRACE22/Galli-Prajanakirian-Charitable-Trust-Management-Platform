const { z } = require('zod');

const {
    isApprovedDonationUrl
} = require('../../utils/donation-url');

// ========================================
// CAMPAIGN TYPES
// ========================================

const campaignTypeSchema = z.enum([
    'FESTIVAL',
    'SPECIAL_OCCASION',
    'GENERAL_SUPPORT',
    'OTHER'
]);

// ========================================
// CAMPAIGN STATUS
// ========================================

const campaignStatusSchema = z.enum([
    'DRAFT',
    'ACTIVE',
    'COMPLETED',
    'CANCELLED'
]);

// ========================================
// DATE VALIDATION
// ========================================

function isValidDate(value) {

    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const year = Number(value.slice(0, 4));

    if (year < 1000 || year > 9999) {
        return false;
    }

    const date = new Date(value + 'T00:00:00Z');

    return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
    );

}

const dateSchema = z.string()
    .trim()
    .refine(
        isValidDate,
        'Enter a valid date in YYYY-MM-DD format'
    );

// ========================================
// APPROVED DONATION URL VALIDATION
// ========================================

const donationUrlSchema = z.string()
    .trim()
    .max(2048)
    .refine(
        isApprovedDonationUrl,
        'Donation URL must be an approved HTTPS donation link'
    )
    .nullable()
    .optional();

// ========================================
// COMMON CAMPAIGN FIELDS
// ========================================

const campaignFields = {

    title: z.string()
        .trim()
        .min(
            3,
            'Campaign title must contain at least 3 characters'
        )
        .max(150),

    description: z.string()
        .trim()
        .max(5000)
        .nullable()
        .optional(),

    campaign_type: campaignTypeSchema,

    start_date: dateSchema,

    end_date: dateSchema,

    donation_info_url: donationUrlSchema

};

// ========================================
// CREATE CAMPAIGN VALIDATION
// ========================================

const createCampaignSchema = z.object({

    ...campaignFields,

    campaign_type: campaignTypeSchema.default(
        'GENERAL_SUPPORT'
    )

})
.strict()
.superRefine((data, ctx) => {

    if (data.end_date < data.start_date) {

        ctx.addIssue({

            code: 'custom',

            path: ['end_date'],

            message:
                'End date cannot be earlier than start date'

        });

    }

});

// ========================================
// UPDATE CAMPAIGN VALIDATION
// ========================================

const updateCampaignSchema = z.object({

    ...campaignFields

})
.partial()
.strict()
.superRefine((data, ctx) => {

    if (Object.keys(data).length === 0) {

        ctx.addIssue({

            code: 'custom',

            message:
                'Provide at least one field to update'

        });

    }

    if (
        data.start_date &&
        data.end_date &&
        data.end_date < data.start_date
    ) {

        ctx.addIssue({

            code: 'custom',

            path: ['end_date'],

            message:
                'End date cannot be earlier than start date'

        });

    }

});

// ========================================
// CAMPAIGN ID VALIDATION
// ========================================

const campaignIdSchema = z.coerce.number()
    .int()
    .positive()
    .max(4294967295);

// ========================================
// CAMPAIGN SEARCH AND FILTERS
// ========================================

const campaignQuerySchema = z.object({

    search: z.string()
        .trim()
        .max(150)
        .optional(),

    campaign_type: campaignTypeSchema.optional(),

    status: campaignStatusSchema.optional(),

    start_date: dateSchema.optional(),

    end_date: dateSchema.optional(),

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

})
.strict()
.superRefine((data, ctx) => {

    if (
        data.start_date &&
        data.end_date &&
        data.end_date < data.start_date
    ) {

        ctx.addIssue({

            code: 'custom',

            path: ['end_date'],

            message: 'Invalid date range'

        });

    }

});

// ========================================
// CAMPAIGN STATUS UPDATE
// ========================================

const updateCampaignStatusSchema = z.object({

    status: campaignStatusSchema

}).strict();

// ========================================
// EXPORT VALIDATION SCHEMAS
// ========================================

module.exports = {

    createCampaignSchema,

    updateCampaignSchema,

    campaignIdSchema,

    campaignQuerySchema,

    updateCampaignStatusSchema

};