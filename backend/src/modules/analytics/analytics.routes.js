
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
    '/overview',
    analyticsController.getAnalyticsOverview
);
router.get(
    '/communications',
    analyticsController.getCommunicationAnalytics
);
router.get(
    '/campaigns/:id',
    analyticsController.getCampaignEngagement
);
router.get(
    '/campaigns',
    analyticsController.getCampaignAnalytics
);

router.get(
    '/link-visits',
    analyticsController.getCampaignVisitAnalytics
);

router.get(
    '/campaign-visits',
    analyticsController.getCampaignVisitAnalytics
);

module.exports = router;
