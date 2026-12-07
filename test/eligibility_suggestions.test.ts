import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OpenAPIHono } from '@hono/zod-openapi';
import type { Db } from '@/db';
import { AppError } from '@/lib/errors';
import { errorHandler } from '@/middleware/error-handler';
import { EligibilityCriteriaSnapshotSchema } from '@/modules/program_offerings/eligibility_suggestions.schema';
import { programOfferingsRoute } from '@/modules/program_offerings/program_offerings.route';
import type { ApplicationsRepo } from '@/repositories/applications';
import { createEligibilitySuggestionsRepo, type EligibilitySuggestionRunDetail, type EligibilitySuggestionsRepo } from '@/repositories/eligibility_suggestions.repo';
import type { ProgramOfferingsRepo } from '@/repositories/program_offerings.repo';
import { createEligibilitySuggestionsService } from '@/services/eligibility_suggestions.service';
import type { AppEnv } from '@/types/app';
import type { ApplicationRecord } from '@/utils/application-helpers';

const offeringId = '22222222-2222-4222-8222-222222222222';
const runId = '33333333-3333-4333-8333-333333333333';
const timestamp = '2026-12-01T00:00:00.000Z';
const actor = { id: 'staff', name: 'Staff', email: 'staff@example.com', role: 'personnel' };
const criteria = {
	minimumPriorityCount: 1,
	priorityProofs: ['fourPs', 'ip', 'pwd'],
	rankingOrder: ['priorityCount desc', 'createdAt asc', 'id asc'],
};

// Only fields used by this service are needed at the repository boundary.
const application = (id: number, overrides: Partial<ApplicationRecord> = {}) => ({
	id: `11111111-1111-4111-8111-${String(id).padStart(12, '0')}`,
	offeringId,
	studentId: `student-${id}`,
	courseId: null,
	student: {},
	offering: { id: offeringId },
	course: null,
	answers: {},
	status: 'pending',
	createdAt: timestamp,
	updatedAt: timestamp,
	...overrides,
}) as ApplicationRecord;

const legacyRun = (applications: ApplicationRecord[]) => ({
	id: runId, offeringId, generatedBy: actor.id, generatedAt: timestamp,
	createdAt: timestamp, updatedAt: timestamp, criteriaSnapshot: { ...criteria },
	suggestedCount: applications.length, generatedByUser: actor,
	suggestions: applications.map((application, index) => ({
		id: `suggestion-${index}`, runId, applicationId: application.id,
		rank: index + 1, gwa: null, annualFamilyIncome: null, priorityProofs: ['fourPs'],
		createdAt: timestamp, updatedAt: timestamp, application,
	})),
}) as EligibilitySuggestionRunDetail;

const fixture = (pending: ApplicationRecord[], existing: EligibilitySuggestionRunDetail | null = null) => {
	let stored = existing;
	let active = false;
	let writes = 0;
	let savedIds: string[] = [];
	let replacement: { id: string; updatedAt: string } | undefined;
	let saveOutcome: 'saved' | 'changed' | 'offering_active' | 'offering_missing' = 'saved';
	const repo = {
		findRunByOfferingId: async () => stored,
		findRunDetail: async () => stored,
		createRunWithSuggestionsAndMarkApplications: async (runData, suggestions, ids, at, snapshots, replaceRun) => {
			writes++;
			if (saveOutcome !== 'saved') return { type: saveOutcome };
			savedIds = ids;
			replacement = replaceRun;
			const updatedApplications = snapshots.map((snapshot) => ({
				...snapshot, status: 'under_review',
			})) as ApplicationRecord[];
			stored = {
				...legacyRun([]), ...runData, id: replaceRun?.id ?? runId, updatedAt: at,
				suggestions: suggestions.map((suggestion) => ({
					...suggestion,
					application: updatedApplications.find((application) => application.id === suggestion.applicationId)!,
				})),
			} as EligibilitySuggestionRunDetail;
			return { type: 'saved', run: stored, updatedApplications: updatedApplications.reverse() };
		},
	} satisfies Partial<EligibilitySuggestionsRepo>;
	const service = createEligibilitySuggestionsService(
		{ findById: async () => ({ id: offeringId, isActive: active }) } as unknown as ProgramOfferingsRepo,
		{ findPendingByOfferingId: async (id: string) => { assert.equal(id, offeringId); return pending; } } as ApplicationsRepo,
		repo as unknown as EligibilitySuggestionsRepo,
	);
	return {
		service, getWrites: () => writes, getSavedIds: () => savedIds,
		getReplacement: () => replacement,
		setActive: () => { active = true; },
		setOutcome: (value: typeof saveOutcome) => { saveOutcome = value; },
	};
};

const conflict = (error: unknown) => error instanceof AppError && error.statusCode === 409;

test('50 pending applicants produce 50 continuous ranks with the 38 zero-point applicants last', async () => {
	const pending = Array.from({ length: 50 }, (_, index) => application(index + 1, {
		answers: index < 12 ? { fourPsId: '4PS-ID' } : {},
	})).reverse();
	const f = fixture(pending);
	const result = await f.service.generate(offeringId, actor);
	assert.equal(result.run.suggestedCount, 50);
	assert.equal(result.run.criteriaSnapshot.minimumPriorityCount, 0);
	assert.equal(result.suggestions.length, 50);
	assert.deepEqual(result.suggestions.map((item) => item.rank), Array.from({ length: 50 }, (_, i) => i + 1));
	assert.deepEqual(result.suggestions.map((item) => item.priorityCount), [...Array(12).fill(1), ...Array(38).fill(0)]);
	assert.deepEqual(result.suggestions.map((item) => item.application.id), [...pending].reverse().map((item) => item.id));
	assert.ok(result.suggestions.every((item) => item.application.status === 'under_review'));
	assert.equal(f.getSavedIds().length, 50);
});

test('priority count, submission date and ID determine ordering; IP counts once', async () => {
	const result = await fixture([
		application(5),
		application(4, { answers: { fourPsId: 'YES' } }),
		application(3, { answers: { ipId: 'ID', indigenousPeopleGroup: 'Group', pwdId: 'PWD' } }),
		application(2, { answers: { fourPsId: 'ID', ipId: 'ID', pwdId: 'ID' } }),
		application(1, { answers: { fourPsId: 'ID' }, createdAt: '2026-11-01T00:00:00.000Z' }),
		application(6, { answers: { fourPsId: 'ID' } }),
	]).service.generate(offeringId, actor);
	assert.deepEqual(result.suggestions.map((item) => item.application.id), [2, 3, 1, 4, 6, 5].map((id) => application(id).id));
	assert.deepEqual(result.suggestions.map((item) => item.priorityCount), [3, 2, 1, 1, 1, 0]);
	assert.deepEqual(result.suggestions[1].priorityProofs, ['ip', 'pwd']);
});

test('placeholder, file-only and legacy applicants remain in the ranking with zero points', async () => {
	const pending = ['', 'NO', 'N/A', 'NONE', 'NOT APPLICABLE', '0', 'FALSE', '-'].map((value, index) =>
		application(index + 1, { answers: { fourPsId: value, ipId: value, pwdId: value } }));
	pending.push(application(20, { fourPsUrl: 'https://example.com/proof', pwdUrl: 'https://example.com/proof', answers: null as unknown as ApplicationRecord['answers'] }));
	const result = await fixture(pending).service.generate(offeringId, actor);
	assert.equal(result.suggestions.length, pending.length);
	assert.ok(result.suggestions.every((item) => item.priorityCount === 0 && item.priorityProofs.length === 0));
});

test('empty runs are allowed; active offerings and existing runs still conflict', async () => {
	const f = fixture([]);
	assert.deepEqual((await f.service.generate(offeringId, actor)).suggestions, []);
	await assert.rejects(f.service.generate(offeringId, actor), conflict);
	const active = fixture([]);
	active.setActive();
	await assert.rejects(active.service.generate(offeringId, actor), conflict);
	assert.equal(active.getWrites(), 0);
});

test('recovery reunites the old 12 under-review applicants and 38 pending applicants in the same run', async () => {
	const reviewed = Array.from({ length: 12 }, (_, i) => application(i + 1, {
		status: 'under_review', answers: { fourPsId: 'ID' },
	}));
	const pending = Array.from({ length: 38 }, (_, i) => application(i + 13));
	const f = fixture(pending, legacyRun(reviewed));
	const result = await f.service.regenerate(offeringId, runId, actor);
	assert.equal(result.run.id, runId);
	assert.equal(result.run.suggestedCount, 50);
	assert.equal(result.suggestions.length, 50);
	assert.equal(f.getReplacement()?.id, runId);
	assert.equal(result.suggestions.at(-1)?.rank, 50);
	assert.equal(result.suggestions.at(-1)?.priorityCount, 0);
	await assert.rejects(f.service.regenerate(offeringId, runId, actor), conflict);
});

test('recovery excludes finalized applications and deduplicates candidates', async () => {
	const reviewed = application(1, { status: 'under_review' });
	const approved = application(2, { status: 'approved', reviewedBy: 'admin' });
	const rejected = application(3, { status: 'rejected', reviewedBy: 'admin' });
	const before = JSON.stringify([approved, rejected]);
	const f = fixture([reviewed, application(4)], legacyRun([reviewed, approved, rejected]));
	const result = await f.service.regenerate(offeringId, runId, actor);
	assert.deepEqual(f.getSavedIds(), [reviewed.id, application(4).id]);
	assert.deepEqual(result.suggestions.map((item) => item.rank), [1, 2]);
	assert.equal(JSON.stringify([approved, rejected]), before);
});

test('recovery rejects missing runs, incompatible historical criteria and active offerings before persistence', async () => {
	await assert.rejects(fixture([]).service.regenerate(offeringId, runId, actor), (error: unknown) => error instanceof AppError && error.statusCode === 404);
	const run = legacyRun([]);
	delete run.criteriaSnapshot.minimumPriorityCount;
	await assert.rejects(fixture([], run).service.regenerate(offeringId, runId, actor), conflict);
	const active = fixture([], legacyRun([]));
	active.setActive();
	await assert.rejects(active.service.regenerate(offeringId, runId, actor), conflict);
	assert.equal(active.getWrites(), 0);
});

test('concurrent changes reported by persistence become a refreshable 409', async () => {
	const f = fixture([application(1)], legacyRun([]));
	f.setOutcome('changed');
	await assert.rejects(f.service.regenerate(offeringId, runId, actor), conflict);
});

test('API criteria accept minimum 0 and retain minimum 1 compatibility', () => {
	assert.equal(EligibilityCriteriaSnapshotSchema.parse({ ...criteria, minimumPriorityCount: 0 }).minimumPriorityCount, 0);
	assert.equal(EligibilityCriteriaSnapshotSchema.parse(criteria).minimumPriorityCount, 1);
});

test('generation and recovery routes deny anonymous and student requests', async () => {
	for (const role of [null, 'student'] as const) {
		const app = new OpenAPIHono<AppEnv>();
		app.onError(errorHandler);
		app.use('*', async (c, next) => {
			c.set('user', role ? { ...actor, role } : null);
			await next();
		});
		app.route('/offerings', programOfferingsRoute);
		for (const path of [
			`/offerings/${offeringId}/eligibility-suggestions/generate`,
			`/offerings/${offeringId}/eligibility-suggestions/runs/${runId}/regenerate`,
		]) {
			const response = await app.request(path, { method: 'POST' });
			assert.equal(response.status, role === null ? 401 : 403);
		}
	}
});

test('OpenAPI publishes the staff recovery endpoint and permits minimumPriorityCount zero', () => {
	const document = programOfferingsRoute.getOpenAPIDocument({ openapi: '3.1.0', info: { title: 'Test', version: '1' } });
	const recovery = document.paths?.['/{id}/eligibility-suggestions/runs/{runId}/regenerate']?.post;
	assert.ok(recovery);
	assert.ok(recovery.responses?.['200']);
	assert.ok(recovery.responses?.['409']);
	assert.match(recovery.description ?? '', /Finalized applications are excluded and never modified/);
});

test('repository refuses stale runs, finalized or changed applications before any writes', async () => {
	const expected = application(1);
	for (const scenario of ['stale_run', 'approved', 'rejected', 'changed_answers', 'missing_application', 'active_offering']) {
		let writes = 0;
		let reads = 0;
		const locked = { ...expected };
		if (scenario === 'approved' || scenario === 'rejected') locked.status = scenario;
		if (scenario === 'changed_answers') locked.updatedAt = '2026-12-02T00:00:00.000Z';
		const results = [
			[{ id: offeringId, isActive: scenario === 'active_offering' }],
			[{ id: runId, updatedAt: scenario === 'stale_run' ? '2026-12-02T00:00:00.000Z' : timestamp }],
			scenario === 'missing_application' ? [] : [locked],
		];
		const query = {
			from: () => query, where: () => query, orderBy: () => query,
			for: async () => results[reads++],
		};
		const write = () => { writes++; throw new Error('Unexpected write'); };
		const tx = { select: () => query, insert: write, update: write, delete: write };
		const db = { transaction: async (callback: (value: typeof tx) => unknown) => callback(tx) } as unknown as Db;
		const result = await createEligibilitySuggestionsRepo(db).createRunWithSuggestionsAndMarkApplications(
			{ offeringId, generatedBy: actor.id, criteriaSnapshot: criteria, suggestedCount: 1 },
			[{ applicationId: expected.id, rank: 1, priorityProofs: [] }],
			[expected.id], timestamp, [expected], { id: runId, updatedAt: timestamp },
		);
		assert.equal(result.type, scenario === 'active_offering' ? 'offering_active' : 'changed', scenario);
		assert.equal(writes, 0, scenario);
	}
});
