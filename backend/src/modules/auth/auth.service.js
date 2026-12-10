const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const {
    pool
} = require('../../config/database');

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

    const hash = admin && admin.status === 'ACTIVE'
        ? admin.password_hash
        : await dummyHashPromise;

    const passwordMatches = await bcrypt.compare(
        password,
        hash
    );

    if (
        !admin ||
        admin.status !== 'ACTIVE' ||
        !passwordMatches
    ) {
        return null;
    }

    if (
        !process.env.JWT_SECRET ||
        process.env.JWT_SECRET.length < 32
    ) {
        throw new Error('JWT configuration is invalid');
    }

    const accessToken = jwt.sign(
        {
            admin_id: admin.admin_id,
            role: admin.role
        },
        process.env.JWT_SECRET,
        {
            algorithm: 'HS256',
            expiresIn: process.env.JWT_EXPIRES_IN || '1h',
            issuer: 'donorconnect',
            audience: 'donorconnect-admin'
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