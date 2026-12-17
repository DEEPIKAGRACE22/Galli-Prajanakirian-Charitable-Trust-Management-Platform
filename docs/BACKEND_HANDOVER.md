# DonorConnect — Backend Handover Guide

**Developer:** Bareeq  
**Branch:** feature/backend-core  
**Project:** Service Learning — Donor Relationship Management and WhatsApp Communication Automation Platform

## 1. Technology Stack

- Node.js and Express.js
- MySQL 8
- JSON Web Tokens (JWT)
- bcrypt password hashing
- Zod input validation
- Helmet, CORS and API rate limiting
- Git and GitHub

## 2. Implemented Modules

- Administrator authentication and secure logout
- Role-based access control
- Donor registration and management
- Donor search, filtering and pagination
- Donor group management
- Consent and opt-out management
- Recipient eligibility verification
- Campaign management
- Campaign lifecycle validation
- Approved donation URL validation
- Database security and JWT revocation

## 3. Installation

Install Node.js, MySQL and Git.

Clone the shared repository and switch to the backend development branch.

Run:

```bash
git checkout feature/backend-core
cd backend
npm install
```

## 4. Database Setup

Execute database/schema.sql using MySQL with an authorized setup account.

For existing installations, execute database/migrations/001_revoked_tokens.sql to add JWT revocation support.

The database contains 11 tables:

- admins
- donors
- donor_groups
- donor_group_members
- campaigns
- message_templates
- scheduled_messages
- communication_logs
- campaign_link_visits
- follow_ups
- revoked_tokens

The database/seed.sql file contains synthetic development data only. Do not execute it against a production database.

Create a dedicated application database account with SELECT, INSERT, UPDATE and DELETE permissions on the DonorConnect database.

## 5. Environment Configuration

Copy backend/.env.example to backend/.env.

Configure the database credentials, JWT secret, frontend origin and approved donation URLs.

Generate a JWT secret using:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Never commit the .env file or share actual credentials.

Production and remote database connections require a trusted CA certificate. Local development permits encrypted connections without certificate identity verification.

## 6. Administrator Setup

Use backend/scripts/create-admin.js to create an administrator account.

Supply the following environment variables:

- SETUP_ADMIN_NAME
- SETUP_ADMIN_EMAIL
- SETUP_ADMIN_PASSWORD

Passwords must contain at least 12 characters and must not exceed 72 UTF-8 bytes.

Run:

```bash
node scripts/create-admin.js
```

Remove temporary password environment variables after account creation.

## 7. Starting the Backend

```bash
npm run dev
```

Default backend URL: http://localhost:3000

API base URL: http://localhost:3000/api

Health endpoint: GET /api/health

Only one backend instance should run on port 3000.

## 8. Available API Modules

| Module | Base endpoint |
|---|---|
| Authentication | /api/auth |
| Donors | /api/donors |
| Donor groups | /api/groups |
| Campaigns | /api/campaigns |

Refer to docs/API_CONTRACT.md for request formats, response formats, endpoint definitions and validation requirements.

Protected endpoints require a valid Bearer JWT.

Donor, group and campaign management currently requires the ADMIN role.

## 9. Frontend Integration

The Angular frontend should communicate with the Express backend through REST APIs.

The frontend must handle authentication errors, validation errors, duplicate records, pagination and unauthorized access.

Donor contacts must be entered privately by authorized trust administrators. Real donor information must never be committed to GitHub.

## 10. WhatsApp Integration

The WhatsApp module must use the shared database and backend architecture.

Use backend/src/modules/groups/recipient.service.js for recipient eligibility verification.

Only active donors with valid opt-in consent are eligible for communication.

Recheck recipient eligibility immediately before sending each message.

Use approved message templates and approved donation URLs. Recheck URL approval before sending or displaying donation links.

Respect opt-out requests and prevent duplicate message delivery.

## 11. Analytics Integration

The analytics module should use communication logs, campaigns, donor records and campaign link visits.

The platform does not collect bank credentials, process payments or track actual donation amounts.

Analytics must focus on communication activity, campaign engagement and recipient participation.

## 12. Testing

The combined regression test command is:

```bash
npm run test:all
```

The backend must be running before executing API integration tests.

Configure temporary TEST_ADMIN_EMAIL, TEST_ADMIN_PASSWORD and TEST_STAFF_PASSWORD environment variables.

Use only a local development database and synthetic test accounts.

| Test suite | Tests |
|---|---:|
| Database security | 10 |
| Authentication | 20 |
| Role-based access control | 28 |
| Donor management | 20 |
| Donor groups | 25 |
| Recipient eligibility | 15 |
| Campaign management | 38 |
| Total | 156 |

The developer reported that all 156 regression tests passed before the final JWT encoding hardening change. Database connectivity and TLS 1.3 encryption were also verified.

## 13. Maintenance

Remove expired token revocations using:

```bash
npm run cleanup:tokens
```

Configure periodic execution during deployment.

Keep temporary staff accounts inactive outside testing.

Run npm audit periodically and review dependency updates.

## 14. Outstanding Verification and Deployment Requirements

- Fresh database installation verification
- Targeted security edge-case testing
- Production TLS certificate verification
- Production database privilege verification
- Integration with frontend, WhatsApp and analytics modules
- Trust approval of donation URLs and communication templates
- WhatsApp Business API configuration
- Production deployment and backup configuration

The backend is intended for development and team integration. Production readiness requires the remaining verification and organizational approvals.