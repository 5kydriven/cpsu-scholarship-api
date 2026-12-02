<!-- TEMPLATE_VERSION: 2.0.0 -->
# Applications, forms and review [TAG:APPLICATIONS]
Updated: 2026-12-02T22:24:38+08:00

## Domain overview
Applications aggregate students, offerings, parents, addresses and document URLs. Published TES/TDP form definitions are immutable versions; submissions retain formVersionId and validated JSON answers.

## Core services
- [createApplicationsService](../../../src/services/applications.service.ts): Ownership, open-offering checks, form validation and review.
- [createApplicationFormsService](../../../src/services/application-forms.service.ts): Publish and read immutable offering form versions.
- [createParentsService](../../../src/services/parents.service.ts): Parent records and batch creation.
- [createAddressesService](../../../src/services/addresses.service.ts): Application address persistence.

## Key schema
- [applications](../../../src/db/schema/applications.ts): UUID; unique student/offering pair, review state, formVersionId and answers.
- [applicationFormVersions](../../../src/db/schema/application_forms.ts): UUID; unique offering/version and stable program type.
- [parents / addresses](../../../src/db/schema/parents.ts): UUID; application children; addresses are defined in addresses.ts.

## Invariants
- Form reads require auth; publication requires personnel. Publication locks the offering, blocks archived offerings and changing its program type.
- Student creation requires owning the submitted student; personnel may submit for an existing student. Version must belong to the offering; published forms make formVersionId mandatory.
- Repository insertion rechecks the open offering under a row lock. Child/profile persistence uses compensating application deletion on failure.
- Approval locks budgets/applications, checks final state and reserved totals, then creates two semester payouts and marks scholarship status.
- R2 upload handling returns PUBLIC_URL-backed URLs; reuse file validation helpers.
