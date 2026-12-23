
const express = require('express');

const analyticsController = require('./analytics.controller');

const {
    authenticate,
    authorize
} = require('../../middleware/auth.middleware');

const router = express.Router();

router.use(authenticate);
router.use(authorize('ADMIN'));

router.get(
    '/campaign-visits',
    analyticsController.getCampaignVisitAnalytics
);

module.exports = router;
