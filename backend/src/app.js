require('dotenv').config({ quiet: true });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const {
    auditMiddleware
} = require('./middleware/audit.middleware');

const { pool } = require('./config/database');

const {
    successResponse,
    errorResponse
} = require('./utils/response');

const {
    notFoundHandler,
    errorHandler
} = require('./middleware/error.middleware');

const authRoutes = require('./modules/auth/auth.routes');
const donorRoutes = require('./modules/donors/donor.routes');
const groupRoutes = require('./modules/groups/group.routes');
const campaignRoutes = require('./modules/campaigns/campaign.routes');
const communicationRoutes = require('./modules/communications/communication.routes');
const analyticsRoutes = require('./modules/analytics/analytics.routes');
const publicCampaignRoutes = require('./modules/campaigns/public-campaign.routes');
const app = express();

app.disable('x-powered-by');

app.use(helmet());

app.use(cors({
    origin: process.env.FRONTEND_URL ||
        ('http:' + '//localhost:4200'),
    methods: [
        'GET', 'POST', 'PUT',
        'PATCH', 'DELETE', 'OPTIONS'
    ],
    allowedHeaders: [
        'Content-Type', 'Authorization'
    ]
}));

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 1000,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res) => errorResponse(
        res,
        'Too many requests. Try again later.',
        'TOO_MANY_REQUESTS',
        429
    )
});

app.use('/api', apiLimiter);

app.use(express.json({
    limit: '100kb'
}));

app.use(express.urlencoded({
    extended: false,
    limit: '100kb'
}));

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

    } catch {

        return errorResponse(
            res,
            'Database connection unavailable',
            'DATABASE_UNAVAILABLE',
            503
        );

    }

});
app.use(auditMiddleware);
app.use('/api/auth', authRoutes);
app.use('/api/donors', donorRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/communications', communicationRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/public/campaigns', publicCampaignRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;