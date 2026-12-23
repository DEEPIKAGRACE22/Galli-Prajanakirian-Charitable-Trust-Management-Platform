# DonorConnect — Shared API Contract

## 1. General Information

Version: 1.0.0
Architecture: REST API
Backend: Node.js and Express
Database: MySQL 8.0
Data Format: JSON

Development Base URL:
http://localhost:3000/api

This document defines the proposed shared API
contract for all DonorConnect development modules.

## 2. Authentication

Protected endpoints require the following header:

Authorization: Bearer <access_token>

Content-Type: application/json

The login endpoint and public campaign information
endpoint do not require administrator authentication.

Webhook endpoints require separate provider
verification and signature validation.

## 3. Standard Success Response

```json
{
    "success": true,
    "message": "Operation completed successfully",
    "data": {}
}
```

## 4. Standard Error Response

```json
{
    "success": false,
    "message": "Operation failed",
    "code": "VALIDATION_ERROR",
    "errors": []
}
```

## 5. HTTP Status Codes

| Code | Meaning |
|---|---|
| 200 | Request successful |
| 201 | Record created |
| 400 | Invalid request |
| 401 | Authentication required |
| 403 | Access forbidden |
| 404 | Record not found |
| 409 | Duplicate or conflicting record |
| 429 | Too many requests |
| 500 | Internal server error |

## 6. Authentication APIs

Owner: Bareeq

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /auth/login | Administrator login |
| POST | /auth/logout | Administrator logout |
| GET | /auth/me | Current administrator |

### POST /auth/login

Request:

```json
{
    "email": "admin@example.invalid",
    "password": "example-password"
}
```

Success response:

```json
{
    "success": true,
    "message": "Login successful",
    "data": {
        "access_token": "<generated-token>",
        "admin": {
            "admin_id": 1,
            "name": "Administrator",
            "email": "admin@example.invalid",
            "role": "ADMIN"
        }
    }
}
```

Password hashes must never appear in API responses.

## 7. Donor Management APIs

Owner: Bareeq

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /donors | Add contact |
| GET | /donors | List and search contacts |
| GET | /donors/:id | Get contact details |
| PUT | /donors/:id | Update contact details |
| PATCH | /donors/:id/status | Activate or deactivate |
| PATCH | /donors/:id/consent | Update consent |

### POST /donors

Request:

```json
{
    "full_name": "Demo Contact",
    "mobile": "+12025550106",
    "email": "contact@example.invalid",
    "category": "GENERAL",
    "notes": "Sample contact"
}
```

Required fields:

- full_name
- mobile

Optional fields:

- email
- category
- notes

Default values:

- consent_status: PENDING
- status: ACTIVE
- category: GENERAL

The backend determines created_by from the
authenticated administrator.

Success response:

```json
{
    "success": true,
    "message": "Contact added successfully",
    "data": {
        "donor_id": 6,
        "full_name": "Demo Contact",
        "mobile": "+12025550106",
        "consent_status": "PENDING",
        "status": "ACTIVE"
    }
}
```

Duplicate mobile numbers return HTTP 409.

Mobile numbers must be normalised to E.164 format.

### GET /donors

Supported query parameters:

- search
- category
- consent_status
- status
- page
- limit

Example:

/donors?category=REGULAR&page=1&limit=20

Paginated response:

```json
{
    "success": true,
    "message": "Contacts retrieved successfully",
    "data": {
        "items": [],
        "pagination": {
            "page": 1,
            "limit": 20,
            "total": 0,
            "total_pages": 0
        }
    }
}
```

Default page: 1
Default limit: 20
Maximum limit: 100

### PUT /donors/:id

Updates contact profile information.

Allowed fields:

- full_name
- mobile
- email
- category
- notes

Consent and account status are managed through
their dedicated endpoints.

### PATCH /donors/:id/status

Request:

```json
{
    "status": "INACTIVE"
}
```

Supported values:

- ACTIVE
- INACTIVE

Inactive contacts must not receive messages.

### PATCH /donors/:id/consent

Request:

```json
{
    "consent_status": "OPTED_IN",
    "consent_source": "Written consent"
}
```

Supported values:

- PENDING
- OPTED_IN
- OPTED_OUT

Valid consent evidence is required for OPTED_IN.

Consent timestamps and opt-out timestamps
are managed by the backend.

Only active contacts with valid OPTED_IN
consent are eligible for communication.

## 8. Donor Group APIs

Owner: Bareeq

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /groups | Create group |
| GET | /groups | List groups |
| GET | /groups/:id | Get group details |
| PUT | /groups/:id | Update group |
| GET | /groups/:id/members | List members |
| POST | /groups/:id/members | Add members |
| DELETE | /groups/:id/members/:donorId | Remove member |

### POST /groups

Request:

```json
{
    "group_name": "Festival Contacts",
    "description": "Contacts for festival campaigns"
}
```

### POST /groups/:id/members

Request:

```json
{
    "donor_ids": [1, 3, 5]
}
```

Duplicate group memberships must not be created.

Group membership does not automatically grant
permission to receive WhatsApp messages.

## 9. Campaign Management APIs

Owner: Bareeq

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /campaigns | Create campaign |
| GET | /campaigns | List campaigns |
| GET | /campaigns/:id | Campaign details |
| PUT | /campaigns/:id | Update campaign |
| PATCH | /campaigns/:id/status | Change status |

### POST /campaigns

Request:

```json
{
    "title": "Christmas Support Campaign",
    "description": "Festival support initiative",
    "campaign_type": "FESTIVAL",
    "start_date": "2026-12-20",
    "end_date": "2026-12-31",
    "donation_info_url": null
}
```

Campaign types:

- FESTIVAL
- SPECIAL_OCCASION
- GENERAL_SUPPORT
- OTHER

Campaign statuses:

- DRAFT
- ACTIVE
- COMPLETED
- CANCELLED

New campaigns default to DRAFT.

The end date cannot precede the start date.

The backend determines created_by from the
authenticated administrator.

Donation information URLs must be approved
by the trust before public use.

### PATCH /campaigns/:id/status

Request:

```json
{
    "status": "ACTIVE"
}
```

The backend must validate status transitions.

## 10. Message Template APIs

Owner: Prarthana

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /templates | Create template |
| GET | /templates | List templates |
| GET | /templates/:id | Template details |
| PUT | /templates/:id | Update template |

Example request:

```json
{
    "template_name": "festival_greeting",
    "message_body": "Hello {{donor_name}}, learn more about {{campaign_name}}.",
    "language": "en"
}
```

Approval statuses:

- DRAFT
- PENDING
- APPROVED
- REJECTED

APPROVED status must reflect actual provider
approval, not an unrestricted frontend setting.

## 11. WhatsApp Communication APIs

Owner: Prarthana

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /whatsapp/preview | Preview message |
| POST | /whatsapp/send | Request immediate send |
| GET | /webhooks/whatsapp | Webhook verification |
| POST | /webhooks/whatsapp | Receive status events |

Example preview request:

```json
{
    "campaign_id": 1,
    "template_id": 1,
    "recipient_group_id": 2
}
```

Immediate send requests must also include
a unique client request identifier for
duplicate-send protection.

The backend must check:

- Administrator authorisation
- Campaign eligibility
- Template approval
- Recipient consent
- Recipient active status
- Duplicate execution protection

Development must use simulated messaging.

## 12. Scheduling APIs

Owner: Prarthana

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /schedules | Schedule message |
| GET | /schedules | List schedules |
| GET | /schedules/:id | Schedule details |
| PUT | /schedules/:id | Edit pending schedule |
| PATCH | /schedules/:id/cancel | Cancel pending schedule |

Example request:

```json
{
    "campaign_id": 1,
    "template_id": 1,
    "recipient_group_id": 2,
    "scheduled_at": "2026-12-25T03:30:00Z"
}
```

Scheduled timestamps must be supplied in ISO 8601
format with a timezone and stored consistently
in UTC.

Only pending schedules may be edited or cancelled.

Recipient eligibility must be checked again
immediately before sending.

## 13. Communication History APIs

Owner: Eliza

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /communications | List communication logs |
| GET | /communications/:id | Communication details |

Supported filters:

- campaign_id
- donor_id
- status
- start_date
- end_date
- page
- limit

Communication statuses:

- PENDING
- PROCESSING
- SENT
- DELIVERED
- READ
- FAILED
- SKIPPED

## 14. Analytics APIs

Owner: Eliza

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /analytics/overview | Dashboard summary |
| GET | /analytics/campaigns | Campaign statistics |
| GET | /analytics/campaigns/:id | Campaign engagement |
| GET | /analytics/communications | Message statistics |
| GET | /analytics/link-visits | Link visit statistics |

Example overview response:

```json
{
    "success": true,
    "message": "Analytics retrieved successfully",
    "data": {
        "total_donors": 5,
        "eligible_donors": 2,
        "total_campaigns": 2,
        "active_campaigns": 0,
        "messages_sent": 2,
        "messages_delivered": 2,
        "messages_read": 1,
        "messages_failed": 0,
        "link_visits": 3
    }
}
```

Sent includes SENT, DELIVERED and READ records.

Delivered includes DELIVERED and READ records.

Read includes READ records.

Analytics must not report donation amounts,
financial transactions or payment conversion.

## 15. Public Campaign APIs

Owner: Eliza, with frontend integration by Deepika

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /public/campaigns/:id | Public campaign information |
| POST | /public/campaigns/:id/visit | Record campaign visit |

Only eligible public campaigns may be displayed.

Public responses must not expose donor details,
administrator details or internal records.

Visit tracking must avoid unnecessary personal data.

Link visits do not represent confirmed donations.

## 16. Optional Follow-up APIs

Owner: Eliza

Implement only after core modules are stable
and the feature is approved.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /follow-ups | Create enquiry |
| GET | /follow-ups | List enquiries |
| PATCH | /follow-ups/:id/status | Update enquiry status |

## 17. Frontend Integration Rules

Owner: Deepika

- Use the shared API base URL.
- Use the agreed request and response formats.
- Include authentication on protected requests.
- Display backend validation errors.
- Do not expose API secrets.
- Use mock responses until APIs are available.
- Do not connect directly to MySQL.

## 18. Shared Development Rules

- Use snake_case JSON field names.
- Use uppercase enum values.
- Use YYYY-MM-DD for date-only fields.
- Use ISO 8601 UTC timestamps for date-time fields.
- Use parameterised database queries.
- Never commit environment secrets.
- Never use real donor data during development.
- Never store payment or banking information.
- Discuss breaking API changes with the team.
- Treat all example records as synthetic data.

## 19. API Ownership

Bareeq:
Authentication, donors, groups, campaigns,
database, Express foundation and validation.

Deepika:
Angular frontend and integration.

Prarthana:
Templates, WhatsApp, scheduling and webhooks.

Eliza:
Communication history, analytics, link visits
and optional follow-ups.

## 20. Contract Status

Version 1.0.0 — Proposed development baseline.

Endpoints are planned, not yet implemented.

All team members should review the contract
before integration.
