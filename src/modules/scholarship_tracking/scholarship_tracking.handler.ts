import type { RouteHandler } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { Errors } from '@/lib/errors';
import { createOffsetPage } from '@/lib/pagination';
import { createScholarshipTrackingRepo } from '@/repositories/scholarship_tracking.repo';
import { createScholarshipTrackingService } from '@/services/scholarship_tracking.service';
import type { AppEnv } from '@/types/app';
import type { createScholarshipTrackingRoute, deleteScholarshipTrackingRoute, getScholarshipTrackingRoute, listScholarshipTrackingRoute, scholarshipTrackingSummaryRoute, updateScholarshipTrackingRoute } from './scholarship_tracking.route';

const getScholarshipTrackingService = (c: Context<AppEnv>) =>
	createScholarshipTrackingService(createScholarshipTrackingRepo(c.get('db')));

const getActorId = (c: Context<AppEnv>) => {
	const user = c.get('user');
	if (!user) throw Errors.unauthorized();
	return user.id;
};

export const listScholarshipTracking: RouteHandler<typeof listScholarshipTrackingRoute, AppEnv> = async (c) => {
	const { page, perPage, sort, order, ...filters } = c.req.valid('query');
	const { rows, total } = await getScholarshipTrackingService(c).listOffset({
		...filters, page, perPage, sortField: sort, sortOrder: order,
	});
	return c.json(createOffsetPage({ rows, total, page, perPage }), 200);
};

export const getScholarshipTrackingSummary: RouteHandler<typeof scholarshipTrackingSummaryRoute, AppEnv> = async (c) => {
	const summary = await getScholarshipTrackingService(c).summary(c.req.valid('query'));
	return c.json(summary, 200);
};

export const getScholarshipTracking: RouteHandler<typeof getScholarshipTrackingRoute, AppEnv> = async (c) => {
	const { id } = c.req.valid('param');
	return c.json(await getScholarshipTrackingService(c).getById(id), 200);
};

export const createScholarshipTracking: RouteHandler<typeof createScholarshipTrackingRoute, AppEnv> = async (c) => {
	const record = await getScholarshipTrackingService(c).create(c.req.valid('json'), getActorId(c));
	return c.json(record, 201);
};

export const updateScholarshipTracking: RouteHandler<typeof updateScholarshipTrackingRoute, AppEnv> = async (c) => {
	const { id } = c.req.valid('param');
	const record = await getScholarshipTrackingService(c).update(id, c.req.valid('json'), getActorId(c));
	return c.json(record, 200);
};

export const deleteScholarshipTracking: RouteHandler<typeof deleteScholarshipTrackingRoute, AppEnv> = async (c) => {
	const { id } = c.req.valid('param');
	await getScholarshipTrackingService(c).archive(id, getActorId(c));
	return c.body(null, 204);
};
