<!-- TEMPLATE_VERSION: 2.0.0 -->
# Payout claims and release [TAG:PAYOUTS]
Updated: 2026-12-02T22:24:38+08:00

## Domain overview
Application approval creates pending semester payouts. Personnel open claim windows; the owning student supplies check details to release a claimable payout. Services map repository result variants into domain errors.

## Core services
- [createPayoutsService](../../../src/services/payouts.service.ts): List own payouts, open claims and submit checks.
- [createApplicationsService](../../../src/services/applications.service.ts): Create semester payouts within budget-checked approval.

## Key schema
- [payouts](../../../src/db/schema/payouts.ts): UUID; applicationId, semester, numeric amount, pending/released state, check and actor metadata.
- [applications](../../../src/db/schema/applications.ts): UUID; approval status and maxPayoutSy cutoff.
- [programOfferings](../../../src/db/schema/program_offerings.ts): UUID; archive state and schoolYear.
- [staffProfiles](../../../src/db/schema/staff_profiles.ts): UUID; claimableBy/releasedBy foreign keys.

## Invariants
- Read route guards and service ownership checks together; student session alone does not authorize another student payout.
- Claims and release run in repository transactions and recheck approved application, pending payout, archive state and school-year cutoff.
- Release additionally requires the owning student and isClaimable; it clears claimability and stores check details.
- Money persists as fixed-scale numeric strings. Approval uses integer-cent calculations derived from offering amounts.
- Closing an offering is distinct from archiving; archived offerings block payout mutation in the current repository.
