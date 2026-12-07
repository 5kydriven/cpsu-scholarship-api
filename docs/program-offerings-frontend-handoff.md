# Frontend handoff: closed program offerings

## Backend change

Closing an offering with `PUT /api/v1/program-offerings/{id}` and the body below preserves the offering, its scholarship program association, and existing applications:

```json
{
  "isActive": false,
  "isArchived": false
}
```

The previous GET handlers applied public visibility rules to every caller. This fix selects the existing unrestricted service methods for authenticated `admin` and `personnel` users.

| Endpoint | Admin/personnel | Student or anonymous |
| --- | --- | --- |
| `GET /api/v1/program-offerings` | All offerings, including inactive and archived, subject to pagination/search | Active, non-archived only |
| `GET /api/v1/program-offerings/cursor` | All offerings, including inactive and archived, subject to pagination | Active, non-archived only |
| `GET /api/v1/program-offerings/{id}` | Existing offering regardless of status | 404 for inactive or archived offerings |

Response shapes remain unchanged: lists use `{ data, meta }`; detail and successful PUT return the raw offering. No new query parameter is required. Send the existing Better Auth session cookie, using `credentials: 'include'` for browser requests. The backend derives access from the authenticated user, not a client-provided role.

`GET /api/v1/applications`, `/applications/cursor`, and `/applications/{id}` remain restricted to admin/personnel. Their queries do not filter by offering activity or archive status. Application responses contain nested `offering`; use `application.offering.id` to associate applicants with an offering. Root `offeringId` is omitted from application responses. List responses are paginated; do not assume the first page contains every applicant or offering. This change adds no server-side offering filter to applications.

## Frontend implementation

1. Remove implicit `isActive` filtering from admin offering lists, selectors, and applicant views. If there is an intentional status filter, expose it clearly and allow closed offerings to be selected. Do not discard applications because their offering is absent from the currently loaded offering page.
2. Display separate states: open (`isActive && !isArchived`), closed (`!isActive && !isArchived`), and archived (`isArchived`). Keep closed offerings navigable with applicant counts, applicant details, and their scholarship program association. Treat archived offerings as read-only.
3. After a successful close, retain the selected offering ID, update the cached offering from the PUT response, and refresh staff offering/application queries. Keep caches separated by authenticated identity and clear them on sign-out or account changes so staff results cannot become public/student results.
4. Keep student submission actions available only for active, non-archived offerings. A stale submission against a closed offering returns 409 with `This offering is not accepting applications`; display the server error and refresh state.
5. Keep eligibility generation accessible for closed offerings through `POST /api/v1/program-offerings/{id}/eligibility-suggestions/generate`. It requires an inactive offering and permits one saved run per offering. Handle 409 for an active offering or an existing run; load existing runs instead of retrying generation. For an existing run with `criteriaSnapshot.minimumPriorityCount === 1`, staff may explicitly recover it through `POST /api/v1/program-offerings/{id}/eligibility-suggestions/runs/{runId}/regenerate`; this replaces the saved ranking in place using current pending applicants plus its still-under-review applicants, including zero-point applicants, while excluding finalized applications and leaving their records untouched. See [the existing frontend handoff](frontend-handoff.md) for ranking and saved-run contracts.
6. Do not offer reopening a closed offering: the existing PUT business rules reject it. Archiving is a separate action for closed offerings; do not send DELETE when the user chooses Close.

## Acceptance checks

- As admin and personnel, open an active offering with known applicants, close it using the body above, and confirm the same ID remains in offset/cursor lists and detail GET. Check every relevant page when needed.
- Confirm the PUT/detail response retains `scholarshipProgramId` and that existing applications remain in staff application lists/details with the same nested `offering.id`. Verify the admin UI still displays them.
- Confirm an archived offering is still readable by staff and displayed as read-only.
- As student and anonymous, confirm closed/archived offerings are absent from offering lists and return 404 on detail GET. Confirm student/anonymous application-list access remains denied.
- Submit a previously loaded student form after closure and confirm 409, then confirm staff can still view existing applicants and generate eligibility suggestions for the closed offering.
- Switch from staff to student/sign out and verify cached staff-only offerings are cleared.

## Validation and rollout

Backend validation: `bun run typecheck` and `git diff --check`. No schema changes or database migration are required. A Git push or merged PR does not itself confirm deployment; verify that the target Worker includes this fix before frontend acceptance testing. Live frontend and database flows were not exercised during this change.
