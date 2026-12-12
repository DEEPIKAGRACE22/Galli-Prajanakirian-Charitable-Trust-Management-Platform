require('dotenv').config({ quiet: true });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const { pool } = require('./config/database');

const {
    successResponse,
    errorResponse
} = require('./utils/response');

const {
    notFoundHandler,
    errorHandler
} = require('./middleware/error.middleware');

// ========================================
// ROUTE IMPORTS
// ========================================

const authRoutes = require('./modules/auth/auth.routes');
const donorRoutes = require('./modules/donors/donor.routes');

const app = express();

app.disable('x-powered-by');

// ========================================
// MIDDLEWARE
// ========================================

app.use(helmet());

app.use(cors({
    origin: process.env.FRONTEND_URL ||
        'http://localhost:4200',

    methods: [
        'GET',
        'POST',
        'PUT',
        'PATCH',
        'DELETE',
        'OPTIONS'
    ],

    allowedHeaders: [
        'Content-Type',
        'Authorization'
    ]
}));

app.use(express.json({
    limit: '100kb'
}));

app.use(express.urlencoded({
    extended: false,
    limit: '100kb'
}));

// ========================================
// ROOT API
// ========================================

app.get('/', (req, res) => {

    return successResponse(
        res,
        'Welcome to DonorConnect API',
        {
            application: 'DonorConnect',
            version: '1.0.0',
            status: 'Running'
        }
    );
});

// ========================================
// HEALTH CHECK API
// ========================================

app.get('/api/health', async (req, res) => {

    try {

        await pool.query('SELECT 1');

        return successResponse(
            res,
            'DonorConnect backend is healthy',
            {
                server: 'Running',
                database: 'Connected',
                timestamp: new Date().toISOString()
            }
        );

    } catch (error) {

        return errorResponse(
            res,
            'Database connection unavailable',
            'DATABASE_UNAVAILABLE',
            503
        );
    }
});

// ========================================
// MODULE ROUTES
// ========================================

app.use('/api/auth', authRoutes);

app.use('/api/donors', donorRoutes);

// Future modules:
// Groups
// Campaigns
// Templates
// WhatsApp
// Scheduler
// Communication History
// Analytics

// ========================================
// ERROR HANDLING
// ========================================

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;