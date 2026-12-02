<!-- TEMPLATE_VERSION: 2.0.0 -->
# Identity, access and onboarding [TAG:AUTH]
Updated: 2026-12-02T22:24:38+08:00

## Domain overview
Better Auth owns email/password users and cookie sessions. withAuth hydrates context; route registration controls authentication and roles. Allowlist verification precedes student registration.

## Core services
- [createStudentAllowlistService](../../../src/services/student_allowlist.service.ts): Verify/import student numbers and mark registration.
- [createStudentsService](../../../src/services/students.service.ts): Look up students and create or clean up profiles.
- [createStaffProfilesService](../../../src/services/staff_profiles.service.ts): Manage staff and synchronize user roles.

## Key schema
- [user/session/account/verification](../../../src/db/schema/auth.ts): Text identities, sessions, accounts and verification records.
- [student](../../../src/db/schema/student.ts): UUID; userId, studentNumber and course links.
- [studentAllowlist](../../../src/db/schema/student_allowlist.ts): UUID; unique studentNumber and registeredUserId.
- [staffProfiles](../../../src/db/schema/staff_profiles.ts): UUID; unique userId.

## Invariants
- Roles are student < personnel < admin; keep USER_ROLES and ROLE_HIERARCHY aligned.
- Public route registration precedes protected groups where applicable; global session hydration does not imply protection.
- Auth APIs return headers; append Set-Cookie separately through the existing helper.
- Review registration cleanup and allowlist linkage together when changing onboarding.
