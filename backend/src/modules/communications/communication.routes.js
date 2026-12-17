
const express = require('express');

const communicationController = require('./communication.controller');

const {
    authenticate,
    authorize
} = require('../../middleware/auth.middleware');

const router = express.Router();

// Authentication and authorization
router.use(authenticate);
router.use(authorize('ADMIN'));

// Get all communication records
router.get(
    '/',
    communicationController.getAllCommunications
);

// Get individual communication record
router.get(
    '/:id',
    communicationController.getCommunicationById
);

module.exports = router;
