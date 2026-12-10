const { z } = require('zod');

const loginSchema = z.object({

    email: z.string()
        .trim()
        .email('Invalid email address')
        .max(150)
        .transform(value => value.toLowerCase()),

    password: z.string()
        .min(1, 'Password is required')
        .refine(
            value => Buffer.byteLength(value, 'utf8') <= 72,
            'Invalid password length'
        )

}).strict();

module.exports = {
    loginSchema
};