const express = require('express');

const donorController = require('./donor.controller');

const {
    authenticate,
    authorize
} = require('../../middleware/auth.middleware');

const router = express.Router();

// ========================================
// PROTECT DONOR ROUTES
// ========================================

router.use(authenticate);

router.use(authorize('ADMIN'));

// ========================================
// DONOR ROUTES
// ========================================

// Register a new donor

router.post(
    '/',
    donorController.createDonor
);

// Retrieve all donors

router.get(
    '/',
    donorController.getAllDonors
);

// Retrieve individual donor details

router.get(
    '/:id',
    donorController.getDonorById
);

// Update donor details

router.put(
    '/:id',
    donorController.updateDonor
);

// Activate or deactivate donor

router.patch(
    '/:id/status',
    donorController.updateDonorStatus
);

module.exports = router;