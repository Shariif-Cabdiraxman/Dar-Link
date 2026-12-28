# Implementation notes

## Implemented

- Persistent SQLite records, request history, staff accounts, inventory, donor reviews and duplicate decisions
- Cookie sessions, password hashing, server-side role checks, origin validation and login throttling
- Consent-based clinical summary restrictions, logged emergency access and privacy review
- Staff onboarding and manual doctor verification
- Identifier-only QR label generation and printing
- API integration tests, permission tests, fixture tests and browser workflow tests

## Remaining deployment work

- Independent security, clinical and privacy assessments
- Facility-scoped authorization and identity-provider integration
- Database encryption, encrypted backups, monitoring and external audit retention
- Credential rotation and recovery procedures
- Offline synchronization with a reviewed conflict and privacy design
- Complete Somali localization
- Broader accessibility testing with assistive technologies

## Data

The development seed contains fictional records dated December 2026. The workspace uses the current UTC date for activity windows and expiry display. Production refuses databases marked as demo-seeded.
