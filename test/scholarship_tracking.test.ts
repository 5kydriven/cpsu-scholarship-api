import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OpenAPIHono } from '@hono/zod-openapi';
import { AppError } from '@/lib/errors';
import { errorHandler } from '@/middleware/error-handler';
import {
	CreateScholarshipTrackingSchema,
	ScholarshipTrackingQuerySchema,
	UpdateScholarshipTrackingSchema,
} from '@/modules/scholarship_tracking/scholarship_tracking.schema';
import { scholarshipTrackingRoute } from '@/modules/scholarship_tracking/scholarship_tracking.route';
import type { ScholarshipTrackingRepo } from '@/repositories/scholarship_tracking.repo';
import { createScholarshipTrackingService } from '@/services/scholarship_tracking.service';
import type { AppEnv, UserRole } from '@/types/app';

const recordId = '11111111-1111-4111-8111-111111111111';
const offeringId = '22222222-2222-4222-8222-222222222222';
const programId = '33333333-3333-4333-8333-333333333333';
const actorId = 'staff-user';

const input = () => ({ offeringId, batchNumber: '13.1', semester: 2 });
type TrackingRecord = NonNullable<Awaited<ReturnType<ScholarshipTrackingRepo['findById']>>>;
const record = (): TrackingRecord => ({
	id: recordId,
	...input(),
	type: null,
	billingStatus: false,
	dateBilled: null,
	payrollStatus: false,
	datePayrolled: null,
	stipendReleaseStatus: false,
	dateReleased: null,
	administrativeCost: null,
	prDate: null,
	prArrived: false,
	liquidationStatus: false,
	dateLiquidated: null,
	isArchived: false,
	createdBy: 'original-user',
	updatedBy: 'original-user',
	createdAt: '2026-12-01T00:00:00.000Z',
	updatedAt: '2026-12-01T00:00:00.000Z',
	scholarshipProgramId: programId,
	scholarGrant: 'TES',
	academicYear: '2025-2026',
});

const fixture = (overrides: Partial<ScholarshipTrackingRepo> = {}) => {
	let stored = record();
	let created: Record<string, unknown> | undefined;
	let updated: Record<string, unknown> | undefined;
	let archivedBy: string | undefined;
	const repo = {
		findById: async () => stored,
		findOffering: async () => ({
			id: offeringId,
			scholarshipProgramId: programId,
			scholarGrant: 'TES',
			academicYear: '2025-2026',
		}),
		create: async (data) => {
			created = data;
			stored = { ...stored, ...data };
			return stored;
		},
		update: async (_id, data) => {
			updated = data;
			stored = { ...stored, ...data };
			return stored;
		},
		archive: async (_id, by) => {
			archivedBy = by;
			stored = { ...stored, isArchived: true, updatedBy: by };
			return stored;
		},
		findManyOffset: async () => ({ rows: [stored], total: 1 }),
		summary: async () => ({ total: 1, billed: 0, payrolled: 0, released: 0, liquidated: 0, prArrived: 0, administrativeCost: '0.00' }),
		...overrides,
	} satisfies ScholarshipTrackingRepo;
	return {
		service: createScholarshipTrackingService(repo),
		getCreated: () => created,
		getUpdated: () => updated,
		getArchivedBy: () => archivedBy,
	};
};

const isAppError = (status: number) => (error: unknown) =>
	error instanceof AppError && error.statusCode === status;

test('tracking inputs preserve decimal batch labels and nullable type', () => {
	const parsed = CreateScholarshipTrackingSchema.parse({ ...input(), batchNumber: ' 25.3 ', type: null });
	assert.equal(parsed.batchNumber, '25.3');
	assert.equal(parsed.type, null);
	for (const type of ['New', 'Continuing']) {
		assert.equal(CreateScholarshipTrackingSchema.parse({ ...input(), type }).type, type);
	}
});

test('tracking validates dates, semester, booleans and exact decimal amounts', () => {
	for (const extra of [
		{ batchNumber: 13.1 },
		{ batchNumber: ' ' },
		{ semester: 3 },
		{ type: 'Renewal' },
		{ billingStatus: 'false' },
		{ dateBilled: '2026-02-30' },
		{ dateBilled: '2026-12-01T00:00:00Z' },
		{ administrativeCost: '-1.00' },
		{ administrativeCost: '0.001' },
		{ administrativeCost: '10000000000.00' },
		{ administrativeCost: 100 },
	]) {
		assert.equal(CreateScholarshipTrackingSchema.safeParse({ ...input(), ...extra }).success, false, JSON.stringify(extra));
	}
	assert.equal(CreateScholarshipTrackingSchema.safeParse({ ...input(), administrativeCost: '9999999999.99', prDate: '2026-12-01', prArrived: false }).success, true);
});

test('clients cannot write derived fields, audit fields, archive state or change an offering', () => {
	for (const extra of [
		{ scholarGrant: 'TDP' },
		{ academicYear: '2026-2027' },
		{ createdBy: 'someone-else' },
		{ updatedBy: 'someone-else' },
		{ isArchived: true },
	]) {
		assert.equal(CreateScholarshipTrackingSchema.safeParse({ ...input(), ...extra }).success, false);
		assert.equal(UpdateScholarshipTrackingSchema.safeParse(extra).success, false);
	}
	assert.equal(UpdateScholarshipTrackingSchema.safeParse({ offeringId }).success, false);
	assert.equal(UpdateScholarshipTrackingSchema.safeParse({}).success, false);
});

test('query booleans retain false and reject unexpected values', () => {
	const query = ScholarshipTrackingQuerySchema.parse({ billingStatus: 'false', payrollStatus: 'true' });
	assert.equal(query.billingStatus, false);
	assert.equal(query.payrollStatus, true);
	assert.equal(ScholarshipTrackingQuerySchema.safeParse({ billingStatus: 'no' }).success, false);
});

test('all four completion statuses require matching dates and vice versa', async () => {
	for (const [status, date] of [
		['billingStatus', 'dateBilled'],
		['payrollStatus', 'datePayrolled'],
		['stipendReleaseStatus', 'dateReleased'],
		['liquidationStatus', 'dateLiquidated'],
	]) {
		for (const extra of [{ [status]: true }, { [date]: '2026-12-01' }]) {
			const { service, getCreated } = fixture();
			await assert.rejects(() => service.create(CreateScholarshipTrackingSchema.parse({ ...input(), ...extra }), actorId), isAppError(422));
			assert.equal(getCreated(), undefined);
		}
		const { service } = fixture();
		const result = await service.create(CreateScholarshipTrackingSchema.parse({ ...input(), [status]: true, [date]: '2026-12-01' }), actorId);
		assert.equal(result[status as keyof typeof result], true);
	}
});

test('create derives display metadata and records the authenticated actor', async () => {
	const { service, getCreated } = fixture();
	const result = await service.create(CreateScholarshipTrackingSchema.parse(input()), actorId);
	assert.equal(getCreated()?.createdBy, actorId);
	assert.equal(getCreated()?.updatedBy, actorId);
	assert.equal(result.scholarGrant, 'TES');
	assert.equal(result.academicYear, '2025-2026');
});

test('batch tracking can be created for a closed and archived offering', async () => {
	const { service, getCreated } = fixture({ findOffering: async () => ({
		id: offeringId,
		scholarshipProgramId: programId,
		scholarGrant: 'TDP',
		academicYear: '2024-2025',
		isActive: false,
		isArchived: true,
	}) });
	await service.create(CreateScholarshipTrackingSchema.parse(input()), actorId);
	assert.equal(getCreated()?.offeringId, offeringId);
});

test('create rejects missing or unsupported scholarship offerings before persistence', async () => {
	const missing = fixture({ findOffering: async () => null });
	await assert.rejects(() => missing.service.create(CreateScholarshipTrackingSchema.parse(input()), actorId), isAppError(404));
	assert.equal(missing.getCreated(), undefined);
	const unsupported = fixture({ findOffering: async () => ({ id: offeringId, scholarshipProgramId: programId, scholarGrant: 'SIDA', academicYear: '2025-2026' }) });
	await assert.rejects(() => unsupported.service.create(CreateScholarshipTrackingSchema.parse(input()), actorId), isAppError(422));
	assert.equal(unsupported.getCreated(), undefined);
});

test('unique conflicts are translated even when nested by the database driver', async () => {
	for (const failure of [{ code: '23505' }, { cause: { code: '23505' } }]) {
		const { service } = fixture({ create: async () => { throw failure; }, update: async () => { throw failure; } });
		await assert.rejects(() => service.create(CreateScholarshipTrackingSchema.parse(input()), actorId), isAppError(409));
		await assert.rejects(() => service.update(recordId, UpdateScholarshipTrackingSchema.parse({ batchNumber: '25.3' }), actorId), isAppError(409));
	}
});

test('PATCH validates the merged status/date state and preserves creator attribution', async () => {
	const { service, getUpdated } = fixture();
	await service.update(recordId, UpdateScholarshipTrackingSchema.parse({ payrollStatus: true, datePayrolled: '2026-12-01' }), actorId);
	assert.equal(getUpdated()?.updatedBy, actorId);
	assert.equal(getUpdated()?.createdBy, undefined);
	await assert.rejects(() => service.update(recordId, UpdateScholarshipTrackingSchema.parse({ payrollStatus: false }), actorId), isAppError(422));
	await assert.rejects(() => service.update(recordId, UpdateScholarshipTrackingSchema.parse({ datePayrolled: null }), actorId), isAppError(422));
	const result = await service.update(recordId, UpdateScholarshipTrackingSchema.parse({ payrollStatus: false, datePayrolled: null }), actorId);
	assert.equal(result.payrollStatus, false);
	assert.equal(result.datePayrolled, null);
	assert.equal(result.createdBy, 'original-user');
});

test('tracking reads archived records but rejects updates to them', async () => {
	const { service, getUpdated } = fixture({ findById: async () => ({ ...record(), isArchived: true }) });
	assert.equal((await service.getById(recordId)).isArchived, true);
	await assert.rejects(() => service.update(recordId, UpdateScholarshipTrackingSchema.parse({ batchNumber: '25.3' }), actorId), isAppError(409));
	assert.equal(getUpdated(), undefined);
});

test('archive records who performed the action and preserves the row', async () => {
	const { service, getArchivedBy } = fixture();
	await service.archive(recordId, actorId);
	assert.equal(getArchivedBy(), actorId);
	assert.equal((await service.getById(recordId)).isArchived, true);
});

const authApp = (role: UserRole | null) => {
	const app = new OpenAPIHono<AppEnv>();
	app.onError(errorHandler);
	app.use('*', async (c, next) => {
		c.set('user', role ? { id: actorId, name: 'Staff', email: 'staff@example.com', role } : null);
		await next();
	});
	app.route('/tracking', scholarshipTrackingRoute);
	return app;
};

test('anonymous and student requests cannot use any tracking endpoint', async () => {
	for (const [role, status] of [[null, 401], ['student', 403]] as const) {
		const app = authApp(role);
		for (const [path, method] of [['/tracking', 'GET'], ['/tracking/summary', 'GET'], [`/tracking/${recordId}`, 'GET'], ['/tracking', 'POST'], [`/tracking/${recordId}`, 'PATCH'], [`/tracking/${recordId}`, 'DELETE']]) {
			const response = await app.request(path, { method, ...(method === 'POST' || method === 'PATCH' ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input()) } : {}) });
			assert.equal(response.status, status, `${role} ${method} ${path}`);
			const body = await response.json() as { error: { code: string; details: unknown[] } };
			assert.equal(body.error.code, status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN');
			assert.deepEqual(body.error.details, []);
		}
	}
});

test('staff reach request validation while personnel are forbidden to archive', async () => {
	for (const role of ['personnel', 'admin'] as const) {
		const app = authApp(role);
		for (const method of ['GET', 'POST', 'PATCH']) {
			const path = method === 'POST' ? '/tracking' : '/tracking/invalid-uuid';
			const response = await app.request(path, { method, ...(method === 'POST' || method === 'PATCH' ? { headers: { 'Content-Type': 'application/json' }, body: '{}' } : {}) });
			assert.equal(response.status, 422, `${role} ${method} passes authorization`);
		}
		const response = await app.request('/tracking/invalid-uuid', { method: 'DELETE' });
		assert.equal(response.status, role === 'admin' ? 422 : 403);
	}
});
