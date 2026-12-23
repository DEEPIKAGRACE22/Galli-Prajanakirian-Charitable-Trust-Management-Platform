
const express = require('express');

const publicCampaignController =
    require('./public-campaign.controller');

const router = express.Router();

router.get(
    '/:id',
    publicCampaignController.getPublicCampaign
);

router.post(
    '/:id/visit',
    publicCampaignController.recordCampaignVisit
);

module.exports = router;
