# Frontend handoff: TES/TDP applications, eligibility, and scholarship tracking

This document describes the implemented API contract for the frontend developer or implementing agent. The backend supports separate TES/TDP form definitions, immutable published versions, structured answers, category-based eligibility ranking, and dedicated batch-level Scholarship Tracking. The frontend pages and admin form editor still need implementation.

## Connection and authentication

- Set the API base URL to the target Worker origin plus `/api/v1`.
- Continue the existing Better Auth cookie flow. Use `credentials: 'include'` for browser requests and `Content-Type: application/json` for JSON writes. The frontend origin must be allowed by the deployment's CORS configuration.
- `GET /auth/me` is unchanged: HTTP 200 returns `{ user, session, student, staff }`. A student submission uses **`student.id`**, not `user.id`, for `studentId`. The student profile can be `null`; show a profile/setup error in that case.
- Actual roles are `student`, `personnel`, and `admin`. “Staff” below means `personnel` or `admin`.
- Inspect the target environment's `/openapi.json` or `/docs` alongside this handoff. Do not assume a code push deployed the Worker.

## Endpoint change matrix

All paths in this table are relative to `/api/v1`. “Raw” means the JSON object itself, without an added `{ data: ... }` wrapper.

| Endpoint | Change and access | Success body | Important failures |
| --- | --- | --- | --- |
| `GET /application-forms/templates` | New; any authenticated user | 200 raw `{ tes, tdp }` starter definitions | 401 |
| `GET /application-forms?offeringId=<uuid>` | New; any authenticated user | 200 `{ data: FormVersion[] }`, numeric version descending | 401, 404 offering, 422 query |
| `GET /application-forms/{id}` | New; any authenticated user | 200 raw `FormVersion` | 401, 404 version, 422 UUID |
| `POST /application-forms` | New; staff only; immediately publishes | 201 raw `FormVersion` | 400 malformed JSON, 401, 403, 404 offering, 409 conflict, 422 body |
| `POST /applications` | Changed; students submit their own profile; staff can submit for a real student | 201 raw application with relations | 400 malformed JSON, 401, 403 ownership, 404 student/offering, 409 closed/duplicate, 422 form/input |
| `GET /applications` and `GET /applications/cursor` | Staff only | Existing pagination envelope `{ data, meta }` | 401, 403; invalid pagination is rejected |
| `GET /applications/{id}` | Staff only | 200 raw application with relations | 401, 403, 404 |
| `POST /applications/{id}/accept` | Staff only | 200 raw approved application | 401, 403, 404, 409 final/budget/conflict, 422 unsupported approval input |
| `POST /applications/accept` | Staff only; body `{ ids: string[] }` | 200 `{ data: Application[] }` | 401, 403, 404, 409 final/budget/conflict, 422 body |
| `POST /program-offerings/{id}/eligibility-suggestions/generate` | Changed ranking; staff only; no body required | 200 `{ run, generatedByUser, suggestions }` | 401, 403, 404, 409 active offering/already generated |
| `POST /program-offerings/{id}/eligibility-suggestions/runs/{runId}/regenerate` | Staff only; no body; recovery of minimumPriorityCount: 1 runs | 200 `{ run, generatedByUser, suggestions }` | 401, 403, 404, 409 active offering/ineligible run/concurrent change |
| `GET /program-offerings/{id}/eligibility-suggestions/runs` | Staff only | 200 `{ data: [{ run, generatedByUser }] }` | 401, 403, 404 |
| `GET /program-offerings/{id}/eligibility-suggestions/runs/{runId}` | Staff only | 200 `{ run, generatedByUser, suggestions }` | 401, 403, 404 |
| `/parents` and `/addresses` standalone CRUD | Changed: every operation is staff only | Existing single-object/list/delete envelopes | 401, 403; versioned writes 409; reparent updates 422 |

No new “my applications” endpoint, applicant application-detail endpoint, or application correction/PATCH endpoint exists. Do not direct a student to the staff-only detail endpoint after submission; use the returned submission response for confirmation.

## Published form versions and setup

A returned `FormVersion` contains `id`, `offeringId`, `programType`, `version`, `memoReference`, `definition`, `publishedAt`, and `createdAt`. `memoReference` can be null. Timestamps are strings. `programType` is `tes` or `tdp`.

Publish with `{ offeringId, version, memoReference?, definition }`. `version` is a required positive integer, at most 2147483647, unique within the offering. `memoReference` is optional/null or a nonblank string up to 500 characters. The backend takes `programType` from `definition.programType`; do not send a separate top-level program type.

All versions within one offering must share one program type. A missing offering returns 404. An archived offering, duplicate version, or conflicting program type returns 409. Publishing does not require the offering to be active, so staff can configure it before opening applications.

There is no automatic seeding. A successful version list with `data: []` means staff must explicitly publish a definition. Show “Application form is not configured” for applicants, and a setup action for staff. Do not silently render the legacy form or submit a guessed template.

An admin editor should fetch starter definitions, clone the selected definition, edit it locally, and publish a new version. Publishing is immediate and immutable: no draft, update, delete, retirement, or “current form” endpoint exists. The frontend can suggest `max(version) + 1`, but the backend does not require monotonically increasing versions; handle a duplicate-version 409 by refreshing the list.

For new applications the UI may choose the highest numeric version from the list. Pin the selected **version ID** in the form state. Existing published versions remain selectable/valid on the backend; do not describe older versions as retired. Never rewrite a saved submission to use a newer version.

## Dynamic renderer contract

```ts
type FormDefinition = {
  programType: 'tes' | 'tdp';
  instructions?: string;
  fields: {
    key: string;
    label: string;
    type: 'text' | 'boolean' | 'select';
    required: boolean;
    options?: string[];
  }[];
  exportColumns: { key: string; header: string }[];
};
type FormAnswers = Record<string, string | boolean | null>;
```

Render shared applicant fields separately from `definition.fields`. Store dynamic values under `answers[field.key]`. Display instructions as plain content; do not execute supplied markup. Keep field order and option order from the definition.

- `text`: string input. Preserve leading zeroes in IDs, ZIP codes, LRN, and region codes. Do not coerce them to numbers.
- `boolean`: actual JSON `true`/`false`, with an unanswered state when needed. Required `false` is a valid answer; do not use a truthiness check for completion.
- `select`: submit the exact option string. Select fields must define a nonempty, unique options list; other field types cannot have options.
- Omit unanswered optional keys or send null. Blank/whitespace strings fail required-field checks. Unknown answer keys are rejected; remove obsolete answers when deliberately switching definitions.
- Keys use lower-camel-compatible identifiers: start with a lowercase letter, then letters/digits, maximum 64 characters. `constructor` and `prototype` are reserved. Field keys and export column keys must be unique within their respective lists.
- Definitions allow at most 100 fields and 150 export columns. Labels/option strings/header strings are nonblank and at most 200 characters; options lists allow at most 100 entries. Instructions allow at most 10000 characters.
- Reserved keys `fourPsId`, `pwdId`, `ipId`, and `indigenousPeopleGroup` must be `text` or `select`, never `boolean`. These fields remain optional; a custom definition need not contain them.

`exportColumns` is logical mapping metadata. It does not implement XLSX generation or define working response-object property paths. There is no new export/download endpoint.

## Submission fields and program rules

New frontend submissions should use the versioned contract: `studentId`, `offeringId`, `formVersionId`, `answers`, `courseId`, `firstName`, `lastName`, `gender`, `birthdate`, `yearLevel`, `email`, `contactNumber`, and `addresses`. `parents` may be omitted for TDP and defaults to `[]`.

Use real UUIDs from the API for student, offering, course, and form version. The form version must belong to the selected offering. `gender` is lowercase `male` or `female`; `birthdate` is a valid ISO date `YYYY-MM-DD`; `email` must be valid. Names/contact must be nonblank. `yearLevel` currently allows only string values `"1"` through `"4"`.

Addresses require one or two records, including a `type: "permanent"` record. Address types are `permanent` or `current`. Each requires nonblank `province`, `cityMunicipality`, and string `zipCode`; `street` is optional/null. TDP does not require `barangay`. TES requires a nonblank permanent `barangay`.

At most two parent records are accepted. Each supplied record requires `type` (`mother`, `father`, or `guardian`), nonblank `firstName`, and nonblank `lastName`. Middle/extension names are optional/null. `vitalStatus`, `occupation`, and `monthlyIncome` are optional for versioned submissions; vital status, when supplied, is `living`, `deceased`, or `unknown`.

TES additionally requires the student's middle name (use `"N/A"` when not applicable) and a mother record with her given name and **maiden surname**. With the starter definition, `answers.lrn`, `answers.region`, and `answers.soloParentDependent` are required. The starter also offers optional PhilSys/4Ps/PWD/IP IDs, disability type, first-generation status, and indigenous people group. Fetch the actual published definition rather than hardcoding these dynamic requirements.

The legacy extras `gwa`, `citizenship`, `birthplace`, `numberOfSiblings`, `schoolSector`, `schoolName`, and `schoolAddress` are optional/nullable for versioned submissions. Do not invent placeholder values to satisfy the old screen. Document URL fields remain compatible storage fields but are not eligibility evidence. The new flow does not require photo/file uploads for category ranking.

This file policy applies to eligibility and the PWD supplement. Generic file uploads and existing payout check-image/release workflows remain available; keep those UI flows unless a separate change requests their removal.

Legacy submissions without `formVersionId` retain the old required extras and parent requirements only while the offering has no published forms. Once any form is published, omitting its version is rejected with 422. The new frontend should always use published versions.

### Complete synthetic TDP request

`POST /api/v1/applications`, JSON body below. These are fictional values and valid UUID shapes, not seeded database records. Replace all referenced UUIDs with real matching records; the form version must use the TDP starter or a compatible definition. The authenticated student must own the referenced student profile.

```json
{
  "studentId": "11111111-1111-4111-8111-111111111111",
  "offeringId": "22222222-2222-4222-8222-222222222222",
  "formVersionId": "33333333-3333-4333-8333-333333333333",
  "courseId": "44444444-4444-4444-8444-444444444444",
  "firstName": "Demo",
  "lastName": "Applicant",
  "gender": "female",
  "birthdate": "2005-01-15",
  "yearLevel": "2",
  "email": "tdp-demo@example.test",
  "contactNumber": "09000000001",
  "answers": {
    "fourPsId": "4PS-DEMO-001",
    "pwdId": "PWD-DEMO-001",
    "ipId": "IP-DEMO-001"
  },
  "parents": [],
  "addresses": [
    {
      "type": "permanent",
      "province": "Example Province",
      "cityMunicipality": "Example City",
      "zipCode": "0001"
    }
  ]
}
```

### Complete synthetic TES request

`POST /api/v1/applications`, using a TES starter-compatible published version. IDs below are fictional references; substitute real records before sending.

```json
{
  "studentId": "55555555-5555-4555-8555-555555555555",
  "offeringId": "66666666-6666-4666-8666-666666666666",
  "formVersionId": "77777777-7777-4777-8777-777777777777",
  "courseId": "44444444-4444-4444-8444-444444444444",
  "firstName": "Sample",
  "lastName": "Applicant",
  "middleName": "N/A",
  "gender": "male",
  "birthdate": "2004-05-20",
  "yearLevel": "3",
  "email": "tes-demo@example.test",
  "contactNumber": "09000000002",
  "answers": {
    "lrn": "000000000001",
    "region": "18",
    "soloParentDependent": false,
    "firstGenerationCollegeStudent": false,
    "disabilityType": "NO",
    "indigenousPeopleGroup": "Example Indigenous Community"
  },
  "parents": [
    {
      "type": "mother",
      "firstName": "Example",
      "lastName": "Maiden"
    }
  ],
  "addresses": [
    {
      "type": "permanent",
      "province": "Example Province",
      "cityMunicipality": "Example Municipality",
      "barangay": "Example Barangay",
      "street": "Example Street",
      "zipCode": "0002"
    }
  ]
}
```

Submission returns a raw application, not `{ data: application }`. It includes `id`, `studentId`, `formVersionId`, `answers`, applicant fields, status/review/timestamp fields, `parents`, `addresses`, nested `offering`, and nested `course` (nullable). Root `offeringId` and `courseId` are omitted in responses; use `offering.id` and `course?.id`. The internal student relation is not included. GWA, income-related parent fields, legacy extras, and legacy applications' form version may be null; render missing values without numeric coercion.

Successful creation updates the submitted student's stored name/course profile and initially creates a pending application. Students cannot submit on behalf of another student (403). Staff may submit for an existing student; a missing target returns 404. Inactive or archived offerings reject submissions with 409, including when the offering closes during submission. Duplicate student/offering submissions return 409.

## Eligibility and approval screens

Generate only after an offering becomes inactive. There is one saved run per offering, and only pending applications are considered. Successful generation includes every pending applicant, including those with zero priority points, and marks them `under_review`. For 50 pending applicants, return all 50 suggestions with ranks 1 through 50; zero-point applicants appear at the bottom. Do not filter zero-point applicants in the UI. An empty run can still be saved, so ask for staff confirmation before generation and handle a second request's 409 by fetching the existing run.

Categories are based on meaningful **string answers**:

| Category returned in `priorityProofs` | Counts when |
| --- | --- |
| `fourPs` | `answers.fourPsId` is meaningful |
| `ip` | `answers.ipId` OR `answers.indigenousPeopleGroup` is meaningful; both together still count once |
| `pwd` | `answers.pwdId` is meaningful |

Blank, `NO`, `N/A`, `NONE`, `NOT APPLICABLE`, `0`, `FALSE`, and `-` do not count; matching ignores case and whitespace/separator variations. Boolean answers do not count. Disability descriptions alone and uploaded document/photo URLs do not count. Missing answers on legacy rows do not qualify through old uploads.

No minimum category count is required. Rank by category count descending (`3 > 2 > 1 > 0`), then application creation time ascending, then application ID ascending. Missing category answers on legacy rows produce zero points and do not exclude the applicant. GWA, annual household income, and parent availability no longer gate or rank new suggestions. Display `priorityCount` and category badges instead of the old GWA/income score.

The suggestion-item fields below are a **partial display fragment**, not a complete endpoint response or complete suggestion item (the required nested application is deliberately not shown):

```json
{
  "rank": 1,
  "priorityCount": 3,
  "priorityProofs": ["fourPs", "ip", "pwd"],
  "gwa": null,
  "annualFamilyIncome": null
}
```

Generate/detail envelopes are `{ run, generatedByUser, suggestions }`; each actual suggestion also includes `application`. Run list is `{ data: [{ run, generatedByUser }] }`. `generatedByUser` may be null on saved reads. A run has `id`, `offeringId`, `generatedBy`, `generatedAt`, `criteriaSnapshot`, and `suggestedCount`.

New criteria snapshots contain `minimumPriorityCount: 0`, `priorityProofs: ["fourPs", "ip", "pwd"]`, and `rankingOrder: ["priorityCount desc", "createdAt asc", "id asc"]`. New suggestion `gwa` and `annualFamilyIncome` values are null. Historical saved numeric values and old criteria remain intact unless staff explicitly recover an affected run through the endpoint below; tolerate optional historical `maxGwa`/`maxAnnualFamilyIncomeExclusive` and old proof names such as `pwdUrl`. Do not relabel old runs as generated under the new criteria or interpret null as zero.

To recover an existing run affected by zero-point filtering, staff can call `POST /api/v1/program-offerings/{id}/eligibility-suggestions/runs/{runId}/regenerate` without a body. Offer this action only for saved runs with `criteriaSnapshot.minimumPriorityCount === 1` and an inactive offering. Ask for confirmation because recovery **replaces the saved ranking in place**: the run ID and creation time stay the same, but generator, generation time, criteria, count, and suggestion rows are refreshed. The previous ranking is not retained as a separate history entry. Older GWA/income runs without minimumPriorityCount: 1 are not eligible for this endpoint.

Recovery ranks all current pending applicants plus applicants from that saved run still `under_review`, deduplicated by application ID. Approved/rejected applicants are excluded from the rebuilt ranking; their application records, approval metadata, payouts, and budget reservations are not modified. Existing `under_review` records are not rewritten; pending records move to `under_review`. An old run containing 12 under-review applicants plus 38 excluded pending applicants becomes 50 suggestions, provided none have been finalized. If some have been finalized, the count reflects the remaining candidates. An empty recovered ranking is allowed.

Recovery is atomic and guarded against concurrent run/application changes. An active offering, an already recovered run, or a concurrent change returns 409 without partial writes. On 409 or an ambiguous network failure, fetch the saved run and refresh applications before deciding whether to retry. Refresh both the ranking and applicant list after success. Normal generation still returns 409 if a saved run exists.

Approval is separate from suggestion generation. Single approval returns the raw approved application; batch approval posts `{ "ids": ["<application UUID>"] }` and returns `{ data: applications }`. Pending and under-review applications can be reviewed; finalized applications conflict. New approvals use a meaningful PWD ID answer for the PWD supplement, not an uploaded proof. Batch budget checks include the supplement and reserve the batch atomically; if the whole batch cannot fit, show 409 and refresh rather than claiming partial success. Existing historical payouts are not rewritten by this change.

## Standalone parents/addresses and errors

Every standalone parent/address read or write now requires staff access. Parent detail uses `GET /parents/{id}`. Staff writes to a versioned application's parents/addresses return 409; do not use these endpoints as an applicant correction workflow. Update bodies cannot include `applicationId` (422), and service checks also prevent moving a record between applications. A missing child/application returns 404. Legacy child creation still has its own full standalone field requirements; use nested submission inputs for the new application flow.

Application/form/parent/address validation uses the central error envelope. A representative 422 response is:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [{ "field": "answers.lrn", "message": "LRN is required" }]
  }
}
```

Map dotted detail fields where possible and always show a form-level fallback; structural union errors can have an empty/root path. A malformed JSON request returns 400 with a validation error code rather than 422. 401 means missing/invalid session; 403 means wrong role or student ownership; 404 means a referenced resource is missing; 409 covers duplicate publication/submission, closed/archived offerings, conflicting program type, immutable child changes, saved generation, finalized review, or insufficient approval budget. Preserve server messages. Do not automatically retry writes after an ambiguous network failure; refresh the relevant state first.

## Ordered frontend implementation and acceptance checklist

1. [ ] Update API types for raw form/application responses, version IDs, structured answers, nullable legacy metrics, and `priorityCount`. Preserve existing pagination envelopes.
2. [ ] Hydrate `/auth/me`; use `student.id` for student submission. Hide staff screens from students and handle 401/403 responses server-side.
3. [ ] Fetch an offering and its version list. Implement explicit unconfigured/closed/archived states. Load a selected version and pin its ID in local form state.
4. [ ] Build shared applicant inputs plus a renderer for all three dynamic types. Verify required `false`, string IDs/ZIPs, unknown-key cleanup, select options, and inline/root server errors.
5. [ ] Implement TES mother/maiden-name/middle-name/permanent-barangay checks and TDP's empty-parent/no-barangay path. Submit complete nested JSON once and show the returned raw application as confirmation.
6. [ ] Implement staff publication from starter/clone definitions, memo references, numeric version suggestions, and 409 refresh. Clearly show immediate immutable publication; avoid UI controls implying draft/edit/delete support.
7. [ ] Update eligibility screens for inactive offerings, existing/empty runs, category counts, saved history, and null-safe metrics. Verify 3/2/1/0 category ordering, all 50 pending applicants returned with ranks 1-50, date/ID ties, IP de-duplication, placeholders, zero-point legacy rows, and rejection of file-only evidence. Recover an affected run and confirm finalized applications remain untouched and repeated recovery returns 409.
8. [ ] Update approval/batch budget conflict handling and category-based PWD supplement display. Remove applicant-facing use of standalone child mutation endpoints.
9. [ ] Verify students cannot submit another profile or use staff lists/details/child CRUD. Verify staff cannot mutate versioned parents/addresses or reparent legacy records. Verify stale closed-offering submissions return 409.
10. [ ] Verify target database migrations and deployed Worker version before frontend release; run the complete TES and TDP flows against the intended development environment.

## Deployment state and remaining work

Migrations `0027_strong_randall_flagg.sql` and `0028_careless_kinsey_walden.sql` were applied to the configured development Neon database during backend implementation. Verify/apply these migrations separately for any other deployment target. Repository commit/push does not deploy a Worker or migrate another database.

No admin UI, actual XLSX exporter, current/retired-version API, applicant correction workflow, or individual scholar metadata workflow was added. HEI/UII, award number, external application ID, batch, and semester should not become invented applicant answers merely because a sample masterlist has those columns. Batch and semester editing for the billing/payroll masterlist is supported by the separate Scholarship Tracking module below. Individual scholar metadata editing and XLSX export remain future work.

The TES sample mentions year levels 5/6, but current input and approval/graduation support remains 1–4. Do not offer unsupported levels until the backend contract is extended. The memo remains the authority for staff publication decisions; starter definitions are editable starting points, and fixed shared TES requirements still apply even if a dynamic field is removed.

Implementation references: `src/lib/application-forms.ts`; `src/modules/application_forms`; `src/modules/applications`; `src/services/applications.service.ts`; `src/services/eligibility_suggestions.service.ts`; `src/modules/program_offerings/eligibility_suggestions.schema.ts`; `src/lib/application-priority-values.ts`; `docs/application-forms.md`.

## Scholarship Tracking: billing and payroll masterlist

Implement the dedicated frontend page at `/admin/scholarship/tracking`. This module tracks an offering's operational batches; it does not represent student applications or individual payout transactions. TES and TDP tabs use the same API with a grant filter. Creating or updating tracking records never releases an individual student's payout, updates a student's liquidation, changes approvals, or changes application eligibility.

The source workbook is `data/Billing and Payroll Masterlist.xlsx`. Its TES and TDP worksheets share the following 16 columns. They contain fractional batch labels such as `13.1` and `25.3`, semesters `1`/`2`, nullable New/Continuing types, booleans, and calendar dates. Some TES rows have unchecked Payroll with a populated Date Payrolled, and dates do not consistently follow billing/payroll order. These inconsistent source rows require review before a future import; this feature does not import the workbook or impose a chronology between its operational dates. The workbook's separate StuFAPS worksheet contains other grants and is outside this TES/TDP module.

| Excel column | API field | Storage and input |
| --- | --- | --- |
| Scholar Grant | `scholarGrant` | Derived from the offering's scholarship program name; read-only |
| Batch No | `batchNumber` | Required trimmed string, 1–100 characters; preserve `13.1`, `25.3`, and other labels as text |
| Type | `type` | `"New"`, `"Continuing"`, or `null`; omission on create means `null` |
| Semester | `semester` | Required integer `1` or `2` |
| Academic Year | `academicYear` | Derived from offering `schoolYear`; read-only, preserves its existing format |
| Billing | `billingStatus` | Boolean, default `false` |
| Date Billed | `dateBilled` | Calendar date `YYYY-MM-DD` or `null` |
| Payroll | `payrollStatus` | Boolean, default `false` |
| Date Payrolled | `datePayrolled` | Calendar date `YYYY-MM-DD` or `null` |
| Stipend Release | `stipendReleaseStatus` | Boolean, default `false` |
| Date Released | `dateReleased` | Calendar date `YYYY-MM-DD` or `null` |
| Administrative Cost | `administrativeCost` | Nullable nonnegative decimal string, up to 10 integer digits and 2 decimal places; database `numeric(12,2)` |
| PR Date | `prDate` | Calendar date `YYYY-MM-DD` or `null`; independent of `prArrived` |
| PR Arrived | `prArrived` | Boolean, default `false` |
| Liquidation | `liquidationStatus` | Boolean, default `false` |
| Date Liquidated | `dateLiquidated` | Calendar date `YYYY-MM-DD` or `null` |

Every record additionally has UUID `id` and `offeringId`, read-only `scholarshipProgramId`, `isArchived`, `createdAt`, `updatedAt`, `createdBy`, and `updatedBy`. Audit user IDs come from the authenticated session, and timestamps are server-generated timestamp strings. The offering and scholarship program are reused rather than duplicated in the tracking table. Grant and academic year values reflect the current associated program/offering on reads.

The dedicated `scholarship_tracking` table references `program_offerings`; one offering can have many batch records. Offering closure or archiving does not remove or hide its tracking history. Tracking has its own archive flag, independent of the offering's flags. The offering and audit-user foreign keys restrict physical deletion while referenced.

The database enforces one record per offering, case-insensitive batch label, semester, and type. `null` type has a single identity for duplicate prevention. Archived records continue to reserve this combination; archiving does not permit a duplicate replacement record.

### Tracking endpoints and permissions

All paths below are relative to `/api/v1`. Use the same session cookies and CORS flow described above. The backend enforces these permissions independently of frontend page visibility.

| Endpoint | Personnel | Admin | Success |
| --- | --- | --- | --- |
| `GET /scholarship-tracking` | Allowed | Allowed | 200 `{ data: TrackingRecord[], meta }` |
| `GET /scholarship-tracking/summary` | Allowed | Allowed | 200 raw summary object |
| `GET /scholarship-tracking/{id}` | Allowed | Allowed | 200 raw tracking record, including archived records |
| `POST /scholarship-tracking` | Allowed | Allowed | 201 raw created tracking record |
| `PATCH /scholarship-tracking/{id}` | Allowed | Allowed | 200 raw updated tracking record |
| `DELETE /scholarship-tracking/{id}` | Forbidden | Allowed | 204, no body; archives rather than physically deletes |

Students have no access to any tracking endpoint (403); requests without a valid session return 401. There is no restore or hard-delete endpoint. Archived tracking records are read-only; repeating DELETE for an already archived record succeeds with 204. Offering closure and offering archiving do not prevent tracking reads, creation, or updates on an otherwise editable tracking record.

### Tracking filters, search, sorting, and summaries

The collection endpoint accepts the parameters below. Filters combine with AND. The summary endpoint accepts the same filters, excluding pagination and sorting; its counts cover all matching records rather than the current page.

| Parameter | Accepted values and behavior |
| --- | --- |
| `page` | Integer >= 1; default `1` |
| `perPage` | Integer 1–100; default `20` |
| `scholarGrant` | `TES` or `TDP`; matches program names case-insensitively after trimming the stored name |
| `scholarshipProgramId` | Program UUID |
| `offeringId` | Offering UUID |
| `batchNumber` | Trimmed string, 1–100 characters; exact case-insensitive match |
| `academicYear` | Trimmed string, 1–100 characters; exact offering `schoolYear` match, so use the value returned by the offering API |
| `semester` | `1` or `2` |
| `type` | `New`, `Continuing`, or literal `null` for records with no type; omit for all types |
| `billingStatus` | Literal `true` or `false` |
| `payrollStatus` | Literal `true` or `false` |
| `stipendReleaseStatus` | Literal `true` or `false` |
| `liquidationStatus` | Literal `true` or `false` |
| `prArrived` | Literal `true` or `false` |
| `isArchived` | Literal `true` for archived tracking records or `false` for unarchived tracking records; default `false`. Omission does not include both groups |
| `search` | Trimmed string up to 200 characters; case-insensitive match across batch, type, academic year, and scholarship program name |
| `sort` | `createdAt` (default), `updatedAt`, `batchNumber`, `semester`, `academicYear`, `dateBilled`, `datePayrolled`, `dateReleased`, `dateLiquidated`, or `administrativeCost` |
| `order` | `asc` or `desc`; default `desc` |

Batch sorting is textual, preserving batch labels rather than treating them as decimal numbers. Sorting uses the record UUID as a tie-breaker. Boolean query strings must be exactly `true`/`false`; do not send `0`, `1`, or checkbox labels. Body statuses are JSON booleans.

Examples:

```http
GET /api/v1/scholarship-tracking?scholarGrant=TES&semester=2&billingStatus=false&page=1&perPage=20&sort=batchNumber&order=asc
GET /api/v1/scholarship-tracking?offeringId=19de75d1-9028-47e1-8be9-46ba976868e1&type=null
GET /api/v1/scholarship-tracking?scholarGrant=TDP&isArchived=true
GET /api/v1/scholarship-tracking/summary?scholarGrant=TES&semester=2
```

The list uses the existing offset envelope. Its `meta` contains `total`, `page`, `perPage`, `totalPages`, `hasNext`, and `hasPrev`. An empty result is `data: []` with `total: 0` and `totalPages: 0`; there is no tracking cursor endpoint.

A representative summary response is:

```json
{
  "total": 12,
  "billed": 8,
  "payrolled": 6,
  "released": 4,
  "liquidated": 2,
  "prArrived": 3,
  "administrativeCost": "12500.00"
}
```

Each summary status count is independent. `administrativeCost` sums non-null costs for matching records and returns a decimal string, including `"0.00"` when none are present. Do not use batch counts or costs as individual scholar payout analytics.

### Tracking create, update, and response examples

Create with `offeringId`, `batchNumber`, and `semester`; all other operational fields are optional. Omitted statuses default to `false`; omitted dates, cost, and type default to `null`. The offering must exist and be associated with a program whose trimmed name is TES or TDP, ignoring case. Offerings with no associated program or a different program are rejected.

```http
POST /api/v1/scholarship-tracking
Content-Type: application/json
```

```json
{
  "offeringId": "19de75d1-9028-47e1-8be9-46ba976868e1",
  "batchNumber": "25.3",
  "type": "New",
  "semester": 1,
  "billingStatus": true,
  "dateBilled": "2026-10-12",
  "administrativeCost": "1250.00",
  "prDate": "2026-10-15",
  "prArrived": false
}
```

A representative 201 response (the raw record, without a `data` wrapper) is:

```json
{
  "id": "e5d41c20-4962-4663-94ca-e25369cc7e8c",
  "offeringId": "19de75d1-9028-47e1-8be9-46ba976868e1",
  "scholarshipProgramId": "07e0c5b8-e22d-4fbb-a2b2-a604dca2a997",
  "scholarGrant": "TDP",
  "academicYear": "2025 - 2026",
  "batchNumber": "25.3",
  "type": "New",
  "semester": 1,
  "billingStatus": true,
  "dateBilled": "2026-10-12",
  "payrollStatus": false,
  "datePayrolled": null,
  "stipendReleaseStatus": false,
  "dateReleased": null,
  "administrativeCost": "1250.00",
  "prDate": "2026-10-15",
  "prArrived": false,
  "liquidationStatus": false,
  "dateLiquidated": null,
  "isArchived": false,
  "createdAt": "2026-12-02T14:00:00.000Z",
  "updatedAt": "2026-12-02T14:00:00.000Z",
  "createdBy": "staff-user-id",
  "updatedBy": "staff-user-id"
}
```

`scholarshipProgramId` and `scholarGrant` can be `null` on historical reads if the existing offering/program association later changes. Preserve nulls in frontend types and do not invent a TES/TDP classification for such a record.

PATCH accepts a nonempty subset of the operational fields in the workbook mapping. It cannot change `offeringId`, derived fields, audit fields, or `isArchived`. Unknown body fields are rejected rather than silently ignored. Omitted PATCH fields retain their stored values; explicit `null` clears a nullable field.

Every completed Billing, Payroll, Stipend Release, or Liquidation status requires its corresponding date. An incomplete status requires a null date. PATCH validates the merged saved record, so update the checkbox and date together when changing completion state:

```http
PATCH /api/v1/scholarship-tracking/e5d41c20-4962-4663-94ca-e25369cc7e8c
Content-Type: application/json
```

```json
{
  "payrollStatus": true,
  "datePayrolled": "2026-11-05"
}
```

To undo that completion, send `{ "payrollStatus": false, "datePayrolled": null }`. Dates are real calendar dates without times or timezone offsets; do not convert date inputs through UTC timestamp serialization. `prDate` is independent of `prArrived` and may be populated while PR has not arrived. There is no requirement that Billing precede Payroll, release, or liquidation.

### Tracking validation and errors

Tracking uses the central `{ error: { code, message, details } }` error envelope. In addition to authentication/authorization failures:

| Status | Tracking cases |
| --- | --- |
| 400 | Malformed JSON |
| 404 | Unknown tracking record or unknown offering on create |
| 409 | Duplicate offering/batch/semester/type combination, including archived records; editing an archived record; a concurrent archive makes a record uneditable; referenced offering/staff account disappears during persistence |
| 422 | Invalid UUID, query, date, boolean, semester, type, cost, empty PATCH, unknown body fields, unsupported offering program, or inconsistent status/date pair |

For example, completing Payroll without a Date Payrolled returns:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      {
        "field": "datePayrolled",
        "message": "datePayrolled is required when payrollStatus is true"
      }
    ]
  }
}
```

Show server validation messages beside their fields and a form-level fallback for root errors. On 409, refresh the relevant list/detail before deciding whether another write is appropriate. Disable edits for archived tracking records, allow staff to browse archived records, and show archive controls only to admins.

### Tracking deployment and implementation references

Scholarship Tracking was deployed to staging on December 2, 2026:

- Origin: `https://cpsu-scholarship-api-staging.tagpuno619.workers.dev`.
- Migration: `0029_famous_black_knight.sql`, applied with `bun run db:migrate:staging`; its SHA-256 matches the latest staging migration ledger entry.
- Worker version: `37090049-4e7c-406c-b577-33b941c855ba`, deployed with `bun run deploy:staging`.
- Validation: `bun run typecheck`, all 27 automated tests, Worker deployment dry run, 11 PostgreSQL constraint checks, and 11 API/database integration checks passed. Database checks used transactions and rolled back all fixtures; individual payout counts remained unchanged.
- Live verification: `/openapi.json` returned 200 and exposes the collection, `/summary`, and `/{id}` contracts. Unauthenticated collection and summary requests returned 401 with the standard error envelope. Authenticated role and write flows were verified in the local route harness against PostgreSQL; a live staff-session flow remains a frontend integration check.

The staging tracking table was empty after deployment verification. The workbook supplied schema examples only; no workbook import was performed. Use `/docs` or `/openapi.json` on the staging origin for integration. Other deployment targets require their own migration and Worker deployment.

Implementation references: `src/db/schema/scholarship_tracking.ts`; `src/repositories/scholarship_tracking.repo.ts`; `src/services/scholarship_tracking.service.ts`; `src/modules/scholarship_tracking`; `src/index.ts`.
