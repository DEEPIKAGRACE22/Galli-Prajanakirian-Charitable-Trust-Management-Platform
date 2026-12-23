require('dotenv').config({ quiet: true });

const bcrypt = require('bcrypt');

const { pool } = require('../src/config/database');

async function createTestStaff() {

    try {

        if (process.env.NODE_ENV !== 'development') {

            throw new Error(
                'Test accounts can only be created in development'
            );

        }

        if (process.env.DB_NAME !== 'donorconnect') {

            throw new Error('Unexpected database');

        }

        const name = 'Test Staff Member';

        const email = 'staff@donorconnect.test';

        const password = process.env.TEST_STAFF_PASSWORD;

        if (
            !password ||
            password.length < 12 ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {

            throw new Error(
                'Password must contain at least 12 characters and at most 72 UTF-8 bytes'
            );

        }

        const [existing] = await pool.execute(

            `SELECT admin_id, role, status
             FROM admins
             WHERE email = ?`,

            [email]

        );

        if (existing.length > 0) {

            console.log('Test staff account already exists');

            console.table(existing);

            return;

        }

        const passwordHash = await bcrypt.hash(
            password,
            12
        );

        const [result] = await pool.execute(

            `INSERT INTO admins (
                name,
                email,
                password_hash,
                role,
                status
            )
            VALUES (?, ?, ?, 'STAFF', 'ACTIVE')`,

            [name, email, passwordHash]

        );

        console.log('');
        console.log('TEST STAFF ACCOUNT CREATED');

        console.table([{

            admin_id: result.insertId,

            name,

            email,

            role: 'STAFF',

            status: 'ACTIVE'

        }]);

    } catch (error) {

        console.error(
            'Staff account setup failed:',
            error.code || error.message
        );

        process.exitCode = 1;

    } finally {

        await pool.end();

    }

}

createTestStaff();