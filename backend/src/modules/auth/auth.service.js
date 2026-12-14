const bcrypt = require('bcrypt');

const jwt = require('jsonwebtoken');

const crypto = require('node:crypto');

const { pool } = require('../../config/database');

const dummyHashPromise = bcrypt.hash(
    'donorconnect-invalid-account-placeholder',
    12
);


async function login(email, password) {

    const [rows] = await pool.execute(

        `SELECT
            admin_id,
            name,
            email,
            password_hash,
            role,
            status
         FROM admins
         WHERE email = ?
         LIMIT 1`,

        [email]

    );

    const admin = rows[0];

    const activeAdmin =
        admin && admin.status === 'ACTIVE';

    const passwordHash = activeAdmin
        ? admin.password_hash
        : await dummyHashPromise;

    const validPassword = await bcrypt.compare(
        password,
        passwordHash
    );

    if (!activeAdmin || !validPassword) {

        return null;

    }

    const secret = process.env.JWT_SECRET;

    if (!secret || secret.length < 32) {

        throw new Error('Invalid JWT configuration');

    }

    const accessToken = jwt.sign(

        {
            admin_id: admin.admin_id,
            role: admin.role
        },

        secret,

        {
            algorithm: 'HS256',

            expiresIn:
                process.env.JWT_EXPIRES_IN || '1h',

            issuer: 'donorconnect',

            audience: 'donorconnect-admin',

            jwtid: crypto.randomUUID()
        }

    );

    return {

        access_token: accessToken,

        admin: {

            admin_id: admin.admin_id,

            name: admin.name,

            email: admin.email,

            role: admin.role

        }

    };

}


module.exports = {

    login

};