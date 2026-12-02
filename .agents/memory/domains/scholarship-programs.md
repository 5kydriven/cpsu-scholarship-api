<!-- TEMPLATE_VERSION: 2.0.0 -->
# Scholarships, offerings and eligibility [TAG:PROGRAMS]
Updated: 2026-12-02T22:24:38+08:00

## Domain overview
Programs and offerings retain existing applications when closed. Offering read handlers choose staff or public service methods using hasRole(personnel); closure and archival are distinct lifecycle states.

## Core services
- [createScholarshipProgramsService](../../../src/services/scholarship_programs.service.ts): Program CRUD and soft archival.
- [createProgramOfferingsService](../../../src/services/program_offerings.service.ts): Staff/public reads and lifecycle checks.
- [createEligibilitySuggestionsService](../../../src/services/eligibility_suggestions.service.ts): Rank pending applications and persist a unique run.

## Key schema
- [scholarshipPrograms](../../../src/db/schema/scholarship_program.ts): UUID; soft archive.
- [programOfferings](../../../src/db/schema/program_offerings.ts): UUID; program association, budget, schoolYear and state.
- [eligibilitySuggestionRuns / eligibilitySuggestions](../../../src/db/schema/eligibility_suggestions.ts): UUID; one run per offering and unique ranks/applications.

## Invariants
- Public/student reads show active, non-archived offerings; personnel/admin reads retain closed and archived records.
- New offerings are active. Closed offerings cannot reopen; archive only after closure. Archived offerings are read-only.
- Closure blocks new application insertion, without deleting existing applicants or program associations.
- Eligibility generation requires an inactive offering and no existing run; it preserves access to closed offering applications.
- Budget and semester amounts use PostgreSQL numeric storage. Courses remain a simple shared lookup.
