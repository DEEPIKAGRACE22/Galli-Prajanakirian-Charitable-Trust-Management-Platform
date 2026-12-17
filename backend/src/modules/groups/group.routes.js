const express = require('express');

const groupController = require('./group.controller');

const {
    authenticate,
    authorize
} = require('../../middleware/auth.middleware');

const router = express.Router();

// ========================================
// PROTECT ALL GROUP ROUTES
// ========================================

router.use(authenticate);

router.use(authorize('ADMIN'));

// ========================================
// CREATE DONOR GROUP
// ========================================

router.post(
    '/',
    groupController.createGroup
);

// ========================================
// GET ALL GROUPS
// ========================================

router.get(
    '/',
    groupController.getAllGroups
);

// ========================================
// GET INDIVIDUAL GROUP
// ========================================

router.get(
    '/:id',
    groupController.getGroupById
);

// ========================================
// UPDATE GROUP
// ========================================

router.put(
    '/:id',
    groupController.updateGroup
);

// ========================================
// ADD DONORS TO GROUP
// ========================================

router.post(
    '/:id/members',
    groupController.addGroupMembers
);

// ========================================
// GET GROUP MEMBERS
// ========================================

router.get(
    '/:id/members',
    groupController.getGroupMembers
);

// ========================================
// REMOVE DONOR FROM GROUP
// ========================================

router.delete(
    '/:id/members/:donorId',
    groupController.removeGroupMember
);

module.exports = router;