
const { z } = require('zod');

// ========================================
// COMMUNICATION STATUS VALUES
// ========================================

const COMMUNICATION_STATUSES = [
    'PENDING',
    'PROCESSING',
    'SENT',
    'DELIVERED',
    'READ',
    'FAILED',
    'SKIPPED'
];

// ========================================
// COMMUNICATION ID VALIDATION
// ========================================

const communicationIdSchema = z.coerce.number()
    .int()
    .positive()
    .max(4294967295);

// ========================================
// DATE VALIDATION
// ========================================

const dateSchema = z.string()
    .regex(
        /^\d{4}-\d{2}-\d{2}$/,
        'Date must use YYYY-MM-DD format'
    )
    .refine(value => {

        const [year, month, day] =
            value.split('-').map(Number);

        const date = new Date(
            Date.UTC(year, month - 1, day)
        );

        return (
            date.getUTCFullYear() === year &&
            date.getUTCMonth() === month - 1 &&
            date.getUTCDate() === day
        );

    }, 'Enter a valid calendar date');

// ========================================
// COMMUNICATION HISTORY QUERY VALIDATION
// ========================================

const communicationQuerySchema = z.object({

    campaign_id: communicationIdSchema.optional(),

    donor_id: communicationIdSchema.optional(),

    status: z.enum(
        COMMUNICATION_STATUSES
    ).optional(),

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

}).strict().refine(

    data => {

        if (
            data.start_date &&
            data.end_date
        ) {

            return data.start_date <= data.end_date;

        }

        return true;

    },

    {
        message: 'End date cannot precede start date',
        path: ['end_date']
    }

);

// ========================================
// EXPORT VALIDATION SCHEMAS
// ========================================

module.exports = {
    communicationIdSchema,
    communicationQuerySchema,
    COMMUNICATION_STATUSES
};
