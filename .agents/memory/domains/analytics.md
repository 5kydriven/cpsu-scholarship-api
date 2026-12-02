<!-- TEMPLATE_VERSION: 2.0.0 -->
# Analytics and optional AI chat [TAG:ANALYTICS]
Updated: 2026-12-02T22:24:38+08:00

## Domain overview
Personnel-only metrics expose filtered scalar, breakdown, series and prediction results. Optional Cloudflare AI classification/answer generation has deterministic fallback behavior.

## Core services
- [createAnalyticsService](../../../src/services/analytics.service.ts): Validate metrics, resolve filters, format results and orchestrate chat.
- [createEligibilitySuggestionsService](../../../src/services/eligibility_suggestions.service.ts): Provide persisted prediction runs consumed by analytics.

## Key schema
- [eligibilitySuggestionRuns / eligibilitySuggestions](../../../src/db/schema/eligibility_suggestions.ts): UUID; run criteria, ranks and snapshot values.
- [applications](../../../src/db/schema/applications.ts): UUID; review and offering counts.
- [studentAllowlist](../../../src/db/schema/student_allowlist.ts): UUID; onboarding and registration metrics.

## Invariants
- All analytics routes require auth and at least personnel. Preserve metric-specific filter validation before query execution.
- Resolve human-readable course, program and offering filters through existing repositories.
- Keep deterministic classifier/fallback paths working when AI is missing, malformed or unavailable.
- Repository queries derive results from domain tables; do not invent an analytics database table.
- Existing test/analytics.service.test.ts uses node:test and repository doubles. It is the current test suite, not proof of coverage for other domains.
