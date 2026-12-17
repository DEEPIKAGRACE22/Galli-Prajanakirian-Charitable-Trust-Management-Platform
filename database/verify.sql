-- ============================================
-- DONORCONNECT DATABASE VERIFICATION
-- Developer: Bareeq Qayoom
-- Run against local development database only
-- ============================================

USE donorconnect;

DROP PROCEDURE IF EXISTS verify_database;

DELIMITER $$

CREATE PROCEDURE verify_database()
BEGIN

    DECLARE test_failed BOOLEAN DEFAULT FALSE;
    DECLARE passed_tests INT DEFAULT 0;
    DECLARE failed_tests INT DEFAULT 0;

    DECLARE admin_ref INT UNSIGNED;
    DECLARE donor_ref INT UNSIGNED;
    DECLARE group_ref INT UNSIGNED;
    DECLARE campaign_ref INT UNSIGNED;
    DECLARE template_ref INT UNSIGNED;
    DECLARE schedule_ref INT UNSIGNED;
    DECLARE new_donor_ref INT UNSIGNED;

    DECLARE result_count INT DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    -- Get synthetic record IDs

    SELECT admin_id INTO admin_ref
    FROM admins
    WHERE email = 'admin@example.invalid';

    SELECT donor_id INTO donor_ref
    FROM donors
    WHERE mobile = '+12025550101';

    SELECT group_id INTO group_ref
    FROM donor_groups
    WHERE group_name = 'Regular Donors';

    SELECT campaign_id INTO campaign_ref
    FROM campaigns
    WHERE title = 'Christmas Support Campaign'
    LIMIT 1;

    SELECT template_id INTO template_ref
    FROM message_templates
    WHERE template_name = 'festival_greeting'
    AND language = 'en';

    SELECT schedule_id INTO schedule_ref
    FROM scheduled_messages
    WHERE campaign_id = campaign_ref
    LIMIT 1;

    IF admin_ref IS NULL
        OR donor_ref IS NULL
        OR group_ref IS NULL
        OR campaign_ref IS NULL
        OR template_ref IS NULL
        OR schedule_ref IS NULL THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Required seed data missing';

    END IF;

    -- ========================================
    -- TEST 1: DATABASE STRUCTURE
    -- ========================================

    SELECT COUNT(*) INTO result_count
    FROM information_schema.tables
    WHERE table_schema = 'donorconnect'
    AND table_type = 'BASE TABLE'
    AND table_name IN (
        'admins',
        'donors',
        'donor_groups',
        'donor_group_members',
        'campaigns',
        'message_templates',
        'scheduled_messages',
        'communication_logs',
        'campaign_link_visits',
        'follow_ups'
    );

    IF result_count = 10 THEN
        SELECT '[PASS] All 10 tables exist' AS result;
        SET passed_tests = passed_tests + 1;
    ELSE
        SELECT '[FAIL] Missing database tables' AS result;
        SET failed_tests = failed_tests + 1;
    END IF;

    -- ========================================
    -- TEST 2: ADD NEW CONTACT
    -- ========================================

    INSERT INTO donors (
        full_name,
        mobile,
        category,
        created_by
    )
    VALUES (
        'Verification Test Contact',
        '+12025550199',
        'GENERAL',
        admin_ref
    );

    SET new_donor_ref = LAST_INSERT_ID();

    SELECT COUNT(*) INTO result_count
    FROM donors
    WHERE donor_id = new_donor_ref
    AND consent_status = 'PENDING'
    AND status = 'ACTIVE';

    IF result_count = 1 THEN
        SELECT '[PASS] New contact added successfully'
        AS result;

        SET passed_tests = passed_tests + 1;
    ELSE
        SELECT '[FAIL] Contact creation failed'
        AS result;

        SET failed_tests = failed_tests + 1;
    END IF;

    -- ========================================
    -- TEST 3: DUPLICATE MOBILE NUMBER
    -- ========================================

    SET test_failed = FALSE;

    BEGIN

        DECLARE CONTINUE HANDLER FOR 1062
        SET test_failed = TRUE;

        INSERT INTO donors (
            full_name,
            mobile
        )
        VALUES (
            'Duplicate Contact',
            '+12025550101'
        );

    END;

    IF test_failed THEN
        SELECT '[PASS] Duplicate mobile rejected'
        AS result;

        SET passed_tests = passed_tests + 1;
    ELSE
        SELECT '[FAIL] Duplicate mobile accepted'
        AS result;

        SET failed_tests = failed_tests + 1;
    END IF;

    -- ========================================
    -- TEST 4: INVALID CAMPAIGN DATES
    -- ========================================

    SET test_failed = FALSE;

    BEGIN

        DECLARE CONTINUE HANDLER FOR 3819
        SET test_failed = TRUE;

        INSERT INTO campaigns (
            title,
            start_date,
            end_date,
            created_by
        )
        VALUES (
            'Invalid Date Campaign',
            '2027-02-10',
            '2027-02-01',
            admin_ref
        );

    END;

    IF test_failed THEN
        SELECT '[PASS] Invalid campaign dates rejected'
        AS result;

        SET passed_tests = passed_tests + 1;
    ELSE
        SELECT '[FAIL] Invalid campaign dates accepted'
        AS result;

        SET failed_tests = failed_tests + 1;
    END IF;

    -- ========================================
    -- TEST 5: INVALID FOREIGN KEY
    -- ========================================

    SET test_failed = FALSE;

    BEGIN

        DECLARE CONTINUE HANDLER FOR 1452
        SET test_failed = TRUE;

        INSERT INTO donor_group_members (
            group_id,
            donor_id
        )
        VALUES (
            0,
            donor_ref
        );

    END;

    IF test_failed THEN
        SELECT '[PASS] Invalid foreign key rejected'
        AS result;

        SET passed_tests = passed_tests + 1;
    ELSE
        SELECT '[FAIL] Invalid foreign key accepted'
        AS result;

        SET failed_tests = failed_tests + 1;
    END IF;

    -- ========================================
    -- TEST 6: DUPLICATE GROUP MEMBERSHIP
    -- ========================================

    SET test_failed = FALSE;

    BEGIN

        DECLARE CONTINUE HANDLER FOR 1062
        SET test_failed = TRUE;

        INSERT INTO donor_group_members (
            group_id,
            donor_id
        )
        VALUES (
            group_ref,
            donor_ref
        );

    END;

    IF test_failed THEN
        SELECT '[PASS] Duplicate group membership rejected'
        AS result;

        SET passed_tests = passed_tests + 1;
    ELSE
        SELECT '[FAIL] Duplicate group membership accepted'
        AS result;

        SET failed_tests = failed_tests + 1;
    END IF;

    -- ========================================
    -- TEST 7: PENDING CONSENT EXCLUSION
    -- ========================================

    SELECT COUNT(*) INTO result_count
    FROM donors
    WHERE donor_id = new_donor_ref
    AND consent_status = 'OPTED_IN'
    AND status = 'ACTIVE';

    IF result_count = 0 THEN
        SELECT '[PASS] Pending consent contact excluded'
        AS result;

        SET passed_tests = passed_tests + 1;
    ELSE
        SELECT '[FAIL] Pending consent contact included'
        AS result;

        SET failed_tests = failed_tests + 1;
    END IF;

    -- ========================================
    -- TEST 8: OPTED-OUT CONTACT EXCLUSION
    -- ========================================

    SELECT COUNT(*) INTO result_count
    FROM donors
    WHERE mobile = '+12025550104'
    AND consent_status = 'OPTED_IN'
    AND status = 'ACTIVE';

    IF result_count = 0 AND EXISTS (
        SELECT 1
        FROM donors
        WHERE mobile = '+12025550104'
        AND consent_status = 'OPTED_OUT'
    ) THEN

        SELECT '[PASS] Opted-out contact excluded'
        AS result;

        SET passed_tests = passed_tests + 1;
    ELSE
        SELECT '[FAIL] Opt-out verification failed'
        AS result;

        SET failed_tests = failed_tests + 1;
    END IF;

    -- ========================================
    -- TEST 9: DUPLICATE SCHEDULED RECIPIENT
    -- ========================================

    INSERT INTO communication_logs (
        campaign_id,
        donor_id,
        template_id,
        schedule_id,
        execution_key,
        status
    )
    VALUES (
        campaign_ref,
        donor_ref,
        template_ref,
        schedule_ref,
        'verification_execution_001',
        'PENDING'
    );

    SET test_failed = FALSE;

    BEGIN

        DECLARE CONTINUE HANDLER FOR 1062
        SET test_failed = TRUE;

        INSERT INTO communication_logs (
            campaign_id,
            donor_id,
            template_id,
            schedule_id,
            execution_key,
            status
        )
        VALUES (
            campaign_ref,
            donor_ref,
            template_ref,
            schedule_ref,
            'verification_execution_002',
            'PENDING'
        );

    END;

    IF test_failed THEN
        SELECT '[PASS] Duplicate scheduled recipient rejected'
        AS result;

        SET passed_tests = passed_tests + 1;
    ELSE
        SELECT '[FAIL] Duplicate scheduled recipient accepted'
        AS result;

        SET failed_tests = failed_tests + 1;
    END IF;

    -- ========================================
    -- TEST 10: INACTIVE CONTACT EXCLUSION
    -- ========================================

    UPDATE donors
    SET status = 'INACTIVE'
    WHERE donor_id = donor_ref;

    SELECT COUNT(*) INTO result_count
    FROM donors
    WHERE donor_id = donor_ref
    AND consent_status = 'OPTED_IN'
    AND status = 'ACTIVE';

    IF result_count = 0 THEN
        SELECT '[PASS] Inactive contact excluded'
        AS result;

        SET passed_tests = passed_tests + 1;
    ELSE
        SELECT '[FAIL] Inactive contact included'
        AS result;

        SET failed_tests = failed_tests + 1;
    END IF;

    -- ========================================
    -- UNDO ALL TEMPORARY TEST DATA
    -- ========================================

    ROLLBACK;

    -- ========================================
    -- FINAL TEST SUMMARY
    -- ========================================

    SELECT
        10 AS total_tests,
        passed_tests AS passed,
        failed_tests AS failed,
        CASE
            WHEN failed_tests = 0
            THEN 'ALL TESTS PASSED'
            ELSE 'TESTS FAILED'
        END AS final_status;

END$$

DELIMITER ;

CALL verify_database();

DROP PROCEDURE IF EXISTS verify_database;