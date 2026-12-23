
const { z } = require('zod');

const campaignVisitQuerySchema = z.object({
    campaign_id: z.coerce.number()
        .int()
        .positive()
        .max(4294967295)
        .optional(),

    start_date: z.string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .refine(value => {
            const date = new Date(`${value}T00:00:00Z`);
            return !Number.isNaN(date.getTime()) &&
                date.toISOString().slice(0, 10) === value;
        }, 'Invalid start date')
        .optional(),

    end_date: z.string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .refine(value => {
            const date = new Date(`${value}T00:00:00Z`);
            return !Number.isNaN(date.getTime()) &&
                date.toISOString().slice(0, 10) === value;
        }, 'Invalid end date')
        .optional()
}).strict().refine(
    data => !data.start_date ||
        !data.end_date ||
        data.start_date <= data.end_date,
    {
        message: 'Start date cannot be later than end date',
        path: ['end_date']
    }
);

module.exports = {
    campaignVisitQuerySchema
};
