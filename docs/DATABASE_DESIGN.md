# DonorConnect — Database Design

## 1. Project Information

- Project: DonorConnect
- Database Developer: Bareeq Qayoom
- Database: MySQL 8.0
- Database Name: donorconnect
- Character Encoding: utf8mb4
- Architecture: Relational Database
- Version: 1.0.0

## 2. Database Overview

The DonorConnect database supports donor management,
administrator authentication, campaign management,
WhatsApp communication, scheduling, communication
history and engagement analytics.

The application does not process payments or store
confidential financial information.

## 3. Database Tables

| Table | Purpose |
|---|---|
| admins | Administrator accounts |
| donors | Donor and contact information |
| donor_groups | Contact group management |
| donor_group_members | Donor-group relationships |
| campaigns | Campaign information |
| message_templates | Reusable WhatsApp templates |
| scheduled_messages | Scheduled communications |
| communication_logs | Message history and status |
| campaign_link_visits | Campaign engagement tracking |
| follow_ups | Optional donor enquiry management |

## 4. Entity Relationship Diagram

```mermaid
erDiagram
    ADMINS ||--o{ CAMPAIGNS : creates
    ADMINS o|--o{ DONORS : adds
    ADMINS ||--o{ SCHEDULED_MESSAGES : schedules
    ADMINS o|--o{ FOLLOW_UPS : handles

    DONORS ||--o{ DONOR_GROUP_MEMBERS : joins
    DONOR_GROUPS ||--o{ DONOR_GROUP_MEMBERS : contains

    CAMPAIGNS ||--o{ SCHEDULED_MESSAGES : includes
    MESSAGE_TEMPLATES ||--o{ SCHEDULED_MESSAGES : uses
    DONOR_GROUPS ||--o{ SCHEDULED_MESSAGES : targets

    CAMPAIGNS ||--o{ COMMUNICATION_LOGS : generates
    DONORS ||--o{ COMMUNICATION_LOGS : receives
    MESSAGE_TEMPLATES ||--o{ COMMUNICATION_LOGS : uses
    SCHEDULED_MESSAGES o|--o{ COMMUNICATION_LOGS : executes

    CAMPAIGNS ||--o{ CAMPAIGN_LINK_VISITS : receives
    DONORS ||--o{ FOLLOW_UPS : requests
```

## 5. Self-Managed Contact Feature

The trust administrator can independently add,
edit, view, search and manage contacts through
the application.

Each contact can contain:

- Full name
- Mobile number
- Optional email address
- Category
- Communication consent
- Account status
- Optional notes

The development team does not require access to
the trust's actual contact list.

New contacts are assigned PENDING consent by default.

## 6. Consent Management

Supported consent statuses:

- PENDING
- OPTED_IN
- OPTED_OUT

Only active contacts with valid OPTED_IN consent
are eligible for campaign communication.

Consent must be checked again immediately before
sending a message.

## 7. Campaign Statuses

- DRAFT
- ACTIVE
- COMPLETED
- CANCELLED

The campaign end date cannot precede its start date.

## 8. Scheduled Message Statuses

- PENDING
- PROCESSING
- COMPLETED
- CANCELLED
- FAILED

Each scheduled recipient must have a unique
communication record for that schedule.

The scheduler must implement execution locking
and safe recovery to prevent duplicate sends.

## 9. Communication Statuses

- PENDING
- PROCESSING
- SENT
- DELIVERED
- READ
- FAILED
- SKIPPED

Communication status updates will be received
through the WhatsApp webhook integration.

## 10. Database Security

- Administrator passwords must be securely hashed.
- Database credentials must not be committed to GitHub.
- Backend queries must be parameterised.
- Mobile numbers must be normalised before insertion.
- Donor information must require authorised access.
- Development must use synthetic records.
- Production data must remain separate from test data.
- Important administrator actions must be logged.
- Application timestamps should use UTC consistently.

## 11. Financial Privacy

The database does not store:

- Bank account credentials
- UPI PINs
- Payment transactions
- Donation amounts
- Bank statements

Analytics measure communication engagement,
not financial contributions.

## 12. Database Setup

From the project root directory:

```cmd
mysql -u root -p < database\schema.sql
```

For local development only:

```cmd
mysql -u root -p < database\seed.sql
```

Run seed.sql only once on an empty development database.

To execute database verification:

```cmd
mysql -u root -p < database\verify.sql
```

Never execute seed.sql or verify.sql against
the production database.

## 13. Database Verification

The verification script covers:

1. Database table existence
2. New contact creation
3. Duplicate mobile number rejection
4. Invalid campaign date rejection
5. Foreign key validation
6. Duplicate group membership rejection
7. Pending consent exclusion
8. Opted-out contact exclusion
9. Duplicate scheduled recipient rejection
10. Inactive contact exclusion

## 14. Team Responsibilities

### Bareeq Qayoom
Backend, database, authentication, donor APIs,
campaign APIs and validation.

### Deepika Grace TT
Angular frontend and application integration.

### Prarthana Gururaj Katti
WhatsApp integration, templates, scheduling
and webhook handling.

### Eliza Miriam Paul
Communication history, analytics, campaign link
visits and optional follow-up functionality.

## 15. Implementation Status

Database schema: Created
Synthetic records: Created
Database verification script: Created
Backend API integration: Pending
Authentication: Pending
Production deployment: Pending

The database schema is the shared foundation
for all development modules.
