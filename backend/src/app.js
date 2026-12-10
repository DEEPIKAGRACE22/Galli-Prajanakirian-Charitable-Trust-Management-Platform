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

const app = express();

// Security middleware
app.disable('x-powered-by');

app.use(helmet());

// Frontend connection
app.use(cors({
    origin: process.env.FRONTEND_URL
        || 'http://localhost:4200',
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

// Request body parsing
app.use(express.json({
    limit: '100kb'
}));

app.use(express.urlencoded({
    extended: false,
    limit: '100kb'
}));

// Welcome endpoint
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

// Health check endpoint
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

// Authentication routes
// Donor management routes
// Donor group routes
// Campaign management routes
// WhatsApp and template routes
// Scheduler routes
// Communication history routes
// Analytics routes

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;