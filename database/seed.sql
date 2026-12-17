-- ============================================
-- DONORCONNECT SYNTHETIC TEST DATA
-- FOR LOCAL DEVELOPMENT ONLY
-- NEVER RUN AGAINST PRODUCTION DATABASE
-- ============================================

USE donorconnect;

START TRANSACTION;

-- ============================================
-- 1. SAMPLE ADMINISTRATOR
-- ============================================

INSERT INTO admins (
    name,
    email,
    password_hash,
    role,
    status
)
VALUES (
    'Demo Administrator',
    'admin@example.invalid',
    'DISABLED_TEST_ACCOUNT',
    'ADMIN',
    'INACTIVE'
);

SET @admin_id = LAST_INSERT_ID();

-- ============================================
-- 2. SAMPLE DONORS / CONTACTS
-- ============================================

INSERT INTO donors (
    full_name,
    mobile,
    email,
    category,
    consent_status,
    consent_recorded_at,
    consent_source,
    opted_out_at,
    notes,
    created_by
)
VALUES
(
    'Demo Donor One',
    '+12025550101',
    'donor1@example.invalid',
    'REGULAR',
    'OPTED_IN',
    NOW(),
    'Synthetic test consent',
    NULL,
    'Synthetic contact',
    @admin_id
),
(
    'Demo Donor Two',
    '+12025550102',
    'donor2@example.invalid',
    'POTENTIAL',
    'PENDING',
    NULL,
    NULL,
    NULL,
    'Awaiting consent',
    @admin_id
),
(
    'Demo Donor Three',
    '+12025550103',
    'donor3@example.invalid',
    'REGULAR',
    'OPTED_IN',
    NOW(),
    'Synthetic test consent',
    NULL,
    'Synthetic contact',
    @admin_id
),
(
    'Demo Donor Four',
    '+12025550104',
    NULL,
    'VOLUNTEER',
    'OPTED_OUT',
    NOW(),
    'Synthetic test consent',
    NOW(),
    'Opted out of messages',
    @admin_id
),
(
    'Demo Donor Five',
    '+12025550105',
    NULL,
    'GENERAL',
    'PENDING',
    NULL,
    NULL,
    NULL,
    'Manually added sample contact',
    @admin_id
);

SET @donor1 = (
    SELECT donor_id FROM donors
    WHERE mobile = '+12025550101'
);

SET @donor2 = (
    SELECT donor_id FROM donors
    WHERE mobile = '+12025550102'
);

SET @donor3 = (
    SELECT donor_id FROM donors
    WHERE mobile = '+12025550103'
);

SET @donor4 = (
    SELECT donor_id FROM donors
    WHERE mobile = '+12025550104'
);

SET @donor5 = (
    SELECT donor_id FROM donors
    WHERE mobile = '+12025550105'
);

-- ============================================
-- 3. DONOR GROUPS
-- ============================================

INSERT INTO donor_groups (
    group_name,
    description
)
VALUES (
    'Regular Donors',
    'Sample regular donor group'
);

SET @group1 = LAST_INSERT_ID();

INSERT INTO donor_groups (
    group_name,
    description
)
VALUES (
    'Festival Campaign Contacts',
    'Sample festival campaign group'
);

SET @group2 = LAST_INSERT_ID();

INSERT INTO donor_groups (
    group_name,
    description
)
VALUES (
    'Volunteers',
    'Sample volunteer group'
);

SET @group3 = LAST_INSERT_ID();

-- ============================================
-- 4. DONOR GROUP MEMBERS
-- ============================================

INSERT INTO donor_group_members (
    group_id,
    donor_id
)
VALUES
(@group1, @donor1),
(@group1, @donor3),
(@group2, @donor1),
(@group2, @donor2),
(@group2, @donor3),
(@group2, @donor5),
(@group3, @donor4);

-- ============================================
-- 5. CAMPAIGNS
-- ============================================

INSERT INTO campaigns (
    title,
    description,
    campaign_type,
    start_date,
    end_date,
    status,
    donation_info_url,
    created_by
)
VALUES (
    'Christmas Support Campaign',
    'Sample festival support campaign',
    'FESTIVAL',
    '2026-12-20',
    '2026-12-31',
    'DRAFT',
    NULL,
    @admin_id
);

SET @campaign1 = LAST_INSERT_ID();

INSERT INTO campaigns (
    title,
    description,
    campaign_type,
    start_date,
    end_date,
    status,
    donation_info_url,
    created_by
)
VALUES (
    'New Year Support Campaign',
    'Sample New Year campaign',
    'SPECIAL_OCCASION',
    '2027-01-01',
    '2027-01-15',
    'DRAFT',
    NULL,
    @admin_id
);

-- ============================================
-- 6. MESSAGE TEMPLATES
-- ============================================

INSERT INTO message_templates (
    template_name,
    message_body,
    language,
    approval_status
)
VALUES (
    'festival_greeting',
    'Hello {{donor_name}}, greetings from the trust. Learn more about {{campaign_name}}.',
    'en',
    'DRAFT'
);

SET @template1 = LAST_INSERT_ID();

INSERT INTO message_templates (
    template_name,
    message_body,
    language,
    approval_status
)
VALUES (
    'general_support',
    'Dear {{donor_name}}, thank you for your continued support.',
    'en',
    'DRAFT'
);

-- ============================================
-- 7. SCHEDULED MESSAGES
-- ============================================

INSERT INTO scheduled_messages (
    campaign_id,
    template_id,
    recipient_group_id,
    scheduled_at,
    status,
    created_by
)
VALUES (
    @campaign1,
    @template1,
    @group2,
    '2026-12-25 09:00:00',
    'CANCELLED',
    @admin_id
);

-- ============================================
-- 8. COMMUNICATION LOGS
-- SIMULATED RESULTS ONLY
-- ============================================

INSERT INTO communication_logs (
    campaign_id,
    donor_id,
    template_id,
    whatsapp_message_id,
    execution_key,
    status,
    sent_at,
    delivered_at,
    read_at
)
VALUES
(
    @campaign1,
    @donor1,
    @template1,
    'mock_message_001',
    'mock_execution_001',
    'READ',
    NOW(),
    NOW(),
    NOW()
),
(
    @campaign1,
    @donor3,
    @template1,
    'mock_message_002',
    'mock_execution_002',
    'DELIVERED',
    NOW(),
    NOW(),
    NULL
);

-- ============================================
-- 9. CAMPAIGN LINK VISITS
-- ============================================

INSERT INTO campaign_link_visits (
    campaign_id,
    source
)
VALUES
(@campaign1, 'WHATSAPP'),
(@campaign1, 'WHATSAPP'),
(@campaign1, 'DIRECT');

-- ============================================
-- 10. OPTIONAL DONOR FOLLOW-UPS
-- ============================================

INSERT INTO follow_ups (
    donor_id,
    enquiry,
    assigned_to,
    due_date,
    status
)
VALUES (
    @donor1,
    'Sample enquiry about trust activities',
    @admin_id,
    '2026-12-28',
    'PENDING'
);

COMMIT;

SELECT 'Synthetic test data inserted successfully'
AS result;