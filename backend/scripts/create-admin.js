const bcrypt = require('bcrypt');
const { z } = require('zod');

const {
    pool
} = require('../src/config/database');

const adminSchema = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(150),
    password: z.string().min(12).refine(
        value => Buffer.byteLength(value, 'utf8') <= 72,
        'Password must not exceed 72 bytes'
    )
});

async function createAdmin() {

    try {

        const result = adminSchema.safeParse({
            name: process.env.SETUP_ADMIN_NAME,
            email: process.env.SETUP_ADMIN_EMAIL,
            password: process.env.SETUP_ADMIN_PASSWORD
        });

        if (!result.success) {
            console.error(
                'Invalid administrator details.'
            );

            console.error(
                'Provide a valid name, email and password of at least 12 characters.'
            );

            process.exitCode = 1;
            return;
        }

        const { name, email, password } = result.data;

        const normalizedEmail = email.toLowerCase();

        const [existing] = await pool.execute(
            'SELECT admin_id FROM admins WHERE email = ?',
            [normalizedEmail]
        );

        if (existing.length > 0) {

            console.error(
                'An administrator with this email already exists.'
            );

            process.exitCode = 1;
            return;
        }

        const passwordHash = await bcrypt.hash(
            password,
            12
        );

        const [insertResult] = await pool.execute(
            `INSERT INTO admins
            (name, email, password_hash, role, status)
            VALUES (?, ?, ?, 'ADMIN', 'ACTIVE')`,
            [
                name,
                normalizedEmail,
                passwordHash
            ]
        );

        console.log('================================');
        console.log('ADMINISTRATOR CREATED');
        console.log('================================');
        console.log('Admin ID:', insertResult.insertId);
        console.log('Name:', name);
        console.log('Email:', normalizedEmail);
        console.log('Role: ADMIN');
        console.log('Status: ACTIVE');
        console.log('Password securely hashed');
        console.log('================================');

    } catch (error) {

        console.error(
            'Administrator creation failed:',
            error.code || error.name
        );

        process.exitCode = 1;

    } finally {

        await pool.end();
    }
}

createAdmin();