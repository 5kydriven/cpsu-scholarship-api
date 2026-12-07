# TES and TDP application forms

The API supports immutable form versions per program offering. Shared student
information stays in typed application columns. Program-specific questions and
their answers use a validated form definition and JSONB answers.

## Publish and submit

1. Authenticate and call `GET /api/v1/application-forms/templates` for the TES and
   TDP starter definitions based on the AY 2026–2027 samples in `data`.
2. Review the definition against the applicable memo. Its `fields` describe extra
   questions; shared core application fields remain part of the submission API.
3. As personnel or admin, call `POST /api/v1/application-forms` with `offeringId`,
   a unique positive integer `version`, optional `memoReference`, and `definition`.
   This immediately publishes a version. There is no draft, update, or delete API.
4. Fetch `GET /api/v1/application-forms?offeringId=<uuid>` to list versions in
   descending version order, or `GET /api/v1/application-forms/<id>` for one.
5. Submit to `POST /api/v1/applications` with the existing shared student fields,
   `formVersionId`, and an `answers` object keyed by the selected definition.

Students may submit only for the student profile linked to their authenticated
account; a missing linked profile or another student's ID returns 403. Personnel
and administrators may submit on a student's behalf. Missing target students
or offerings return 404; inactive or archived offerings reject new
submissions with 409. Offering availability is checked again under a database
lock when inserting the application.

The first publication establishes TES or TDP for that offering. Later versions
must retain that program type. Use separate offerings for TES and TDP. Publication
is serialized per offering to prevent conflicting concurrent first publications.
Archived offerings cannot receive new form versions.

New memo requirements are published as a new version. Earlier versions remain
readable and submittable, so an in-progress form can retain its original version.
The server checks that the submitted version belongs to the selected offering.
It rejects unknown answers, missing required answers, incorrect types, and values
outside configured choices. Required boolean answers accept `false`.

Legacy submissions without a version remain supported only for offerings that
have no published form. Once an offering has a version, the version is mandatory.

## Shared fields and differences

Versioned submissions require `studentId`, `offeringId`, `courseId`, first/last
names, `gender` (`male` or `female`), ISO `birthdate`, `yearLevel`, email, contact
number, and a permanent address with city/municipality, province, and ZIP code.
Names and address fields cannot be blank. Identifiers and ZIP codes remain text.

TES additionally requires the student's middle name (`N/A` when not applicable),
a mother record with given name and maiden surname,
and a permanent barangay. Its starter questions require LRN, permanent region
code, and solo-parent dependency. PhilSys ID, 4Ps ID, PWD ID, IP ID, disability type,
first-generation status, and IP group are optional. The father record is optional.
Parent occupation, vital status, and income may be omitted in versioned forms.

TDP permits an empty parent array and omitted barangay. Its starter definition
includes optional 4Ps ID, PWD ID, IP ID, and IP group questions for eligibility.
HEI name/UII, award number, external
application ID, batch, academic year, and semester are administrative data; they
are not unrestricted applicant answers.

Legacy GWA, citizenship, birthplace, siblings, and school details may be omitted
in versioned submissions. GWA, family income, and parent records are not required
for eligibility recommendations. A populated, non-placeholder PWD ID qualifies
for the offering's configured PWD supplement at approval. Upload URLs and
disability descriptions do not qualify for that supplement. Both generated
semester payouts and the budget reservation include the supplement. Bulk
approval validates the complete batch budget before changing any applications.

## Eligibility recommendations

Personnel can generate recommendations once per inactive offering. Only pending
applications for that offering are considered, including applicants with zero
priority points. The snapshot uses `minimumPriorityCount: 0`. Points come from:

- 4Ps: a populated `answers.fourPsId`.
- IP: a populated `answers.indigenousPeopleGroup` or `answers.ipId`.
- PWD: a populated `answers.pwdId`.

Each category counts once, even if both an ID and its corresponding description
are present. Empty text, `NO`, `N/A`, `NONE`, `NOT APPLICABLE`, `0`, `FALSE`, and
dash placeholders do not qualify. Uploaded files, photo/document URLs, and
disability descriptions do not count. These values are applicant declarations.
The optional PWD/IP ID questions supplement the supplied sample columns for
this eligibility policy; they do not add official workbook export columns.

Applicants with all three categories rank before those with two, followed by
those with one, then those with zero. All applicants receive continuous ranks
from 1 through the pending applicant count. Equal counts use earlier submission time, then application ID
for a deterministic tie-break. GWA and income do not filter or break ties.

Staff can explicitly recover affected minimum-1 runs using
`POST /api/v1/program-offerings/{id}/eligibility-suggestions/runs/{runId}/regenerate`.
Recovery replaces the saved ranking in place, including current pending applicants
and previously recommended applicants still under review. Finalized applicants
are excluded and their records are untouched. Generation and recovery only move
pending applicants to `under_review`; approval remains manual with existing budget
validation. See `frontend-handoff.md` for recovery conflicts and refresh behavior.

New recommendation responses include `priorityCount` and canonical categories
(`fourPs`, `ip`, `pwd`) in `priorityProofs`. GWA and income are `null` on new
recommendation rows. Historical runs retain their saved criteria, ranks, and
numeric values; reading them does not recompute their rankings. Generating a run
moves recommended applications to `under_review`; staff still approves or rejects
them separately.

Publish a new form version to expose newly added ID questions in an offering
that already has a published definition. Existing definitions are not rewritten.

## Current boundaries

- This is the backend foundation. There is no admin editor or Excel file exporter
  yet. `exportColumns` records ordered logical column keys and headers; it does
  not implement workbook layout, cell mappings, or value transformations.
- TES export will need sex encoded as `0`/`1`; TDP uses `MALE`/`FEMALE`.
  Date, phone, and identifier formatting must follow each template.
- TDP administrative fields need a staff workflow and storage before complete
  masterlist exports can be produced.
- Core field requirements and document-upload rules remain in application code.
  Definition fields currently support text, boolean, and select questions.
- Published definitions are immutable. Standalone parent/address endpoints
  require personnel or admin access. Records belonging to versioned submissions
  cannot be created, edited, or deleted through those endpoints (409). Legacy
  records remain editable by staff, but cannot be moved to another application.
- Eligibility question keys `fourPsId`, `pwdId`, `ipId`, and
  `indigenousPeopleGroup` must use text or select fields, not boolean fields.
- Schema validation failures in application, form, parent, and address requests
  return 422 with the shared error envelope. Malformed JSON returns 400.
- Year levels remain 1–4 because approval calculates graduation using a four-year
  course assumption. The TES sample permits 5–6; supporting those requires course
  duration and graduation-rule changes together.
- The TES instructions mention household per-capita income without a matching
  Annex 1 column. The starter does not make it mandatory.
- Staff must confirm required questions against the memo before publication.
  The populated TDP masterlist alone does not define every applicant requirement.

## Database setup

Run the generated migration through the project's normal migration workflow
before using these endpoints. Migration generation does not apply it to any
database. It adds `application_form_versions`, application `formVersionId` and
`answers`, and relaxes fields absent from the supplied forms. The legacy create
contract still requires its original fields.
