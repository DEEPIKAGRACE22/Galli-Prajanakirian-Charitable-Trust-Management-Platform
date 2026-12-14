const express = require('express');

const campaignController = require('./campaign.controller');

const {
    authenticate,
    authorize
} = require('../../middleware/auth.middleware');

const router = express.Router();

// ========================================
// AUTHENTICATION AND AUTHORIZATION
// ========================================

router.use(authenticate);

router.use(authorize('ADMIN'));

// ========================================
// CREATE CAMPAIGN
// ========================================

router.post(
    '/',
    campaignController.createCampaign
);

// ========================================
// GET ALL CAMPAIGNS
// ========================================

router.get(
    '/',
    campaignController.getAllCampaigns
);

// ========================================
// GET INDIVIDUAL CAMPAIGN
// ========================================

router.get(
    '/:id',
    campaignController.getCampaignById
);

// ========================================
// UPDATE CAMPAIGN DETAILS
// ========================================

router.put(
    '/:id',
    campaignController.updateCampaign
);

// ========================================
// UPDATE CAMPAIGN STATUS
// ========================================

router.patch(
    '/:id/status',
    campaignController.updateCampaignStatus
);

// ========================================
// EXPORT ROUTER
// ========================================

module.exports = router;