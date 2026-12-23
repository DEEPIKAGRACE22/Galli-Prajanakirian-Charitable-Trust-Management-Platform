const express = require('express');

const donorController = require('./donor.controller');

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
// CREATE DONOR
// ========================================

router.post(
    '/',
    donorController.createDonor
);

// ========================================
// GET ALL DONORS
// ========================================

router.get(
    '/',
    donorController.getAllDonors
);

// ========================================
// GET INDIVIDUAL DONOR
// ========================================

router.get(
    '/:id',
    donorController.getDonorById
);

// ========================================
// UPDATE DONOR
// ========================================

router.put(
    '/:id',
    donorController.updateDonor
);

// ========================================
// UPDATE DONOR STATUS
// ========================================

router.patch(
    '/:id/status',
    donorController.updateDonorStatus
);

// ========================================
// UPDATE DONOR CONSENT
// ========================================

router.patch(
    '/:id/consent',
    donorController.updateDonorConsent
);

// ========================================
// EXPORT ROUTER
// ========================================

module.exports = router;