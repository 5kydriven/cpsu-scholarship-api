import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { deletedNoContent, jsonBody, jsonCreated, jsonOk } from '@/lib/openapi-helpers';
import { requireAuth } from '@/middleware/require-auth';
import { requireRole } from '@/middleware/require-role';
import type { AppEnv } from '@/types/app';
import { createScholarshipTracking, deleteScholarshipTracking, getScholarshipTracking, getScholarshipTrackingSummary, listScholarshipTracking, updateScholarshipTracking } from './scholarship_tracking.handler';
import { CreateScholarshipTrackingSchema, ScholarshipTrackingErrorSchema, ScholarshipTrackingFiltersSchema, ScholarshipTrackingOffsetResponseSchema, ScholarshipTrackingParamsSchema, ScholarshipTrackingQuerySchema, ScholarshipTrackingResponseSchema, ScholarshipTrackingSummaryResponseSchema, UpdateScholarshipTrackingSchema } from './scholarship_tracking.schema';

const authResponses = {
	401: { ...jsonOk(ScholarshipTrackingErrorSchema), description: 'Authentication required' },
	403: { ...jsonOk(ScholarshipTrackingErrorSchema), description: 'Insufficient role' },
	422: { ...jsonOk(ScholarshipTrackingErrorSchema), description: 'Request validation failed' },
};
const missingResponse = { ...jsonOk(ScholarshipTrackingErrorSchema), description: 'Tracking record or offering not found' };
const conflictResponse = { ...jsonOk(ScholarshipTrackingErrorSchema), description: 'Duplicate tracking identity, archived record, or concurrent update conflict' };
const malformedResponse = { ...jsonOk(ScholarshipTrackingErrorSchema), description: 'Malformed JSON request body' };

export const listScholarshipTrackingRoute = createRoute({
	method: 'get', path: '/', tags: ['Scholarship Tracking'],
	summary: 'List scholarship batch tracking records (admin/personnel)',
	description: 'Offset pagination; closed and archived offerings remain visible. Archived tracking records are excluded unless isArchived=true. Batch number sorting is lexical.',
	request: { query: ScholarshipTrackingQuerySchema },
	responses: { 200: jsonOk(ScholarshipTrackingOffsetResponseSchema), ...authResponses },
});

export const scholarshipTrackingSummaryRoute = createRoute({
	method: 'get', path: '/summary', tags: ['Scholarship Tracking'],
	summary: 'Summarize scholarship batch tracking for matching filters (admin/personnel)',
	description: 'Counts and administrative cost sum over all matching records, independent of pagination. This does not summarize individual payouts.',
	request: { query: ScholarshipTrackingFiltersSchema },
	responses: { 200: jsonOk(ScholarshipTrackingSummaryResponseSchema), ...authResponses },
});

export const getScholarshipTrackingRoute = createRoute({
	method: 'get', path: '/{id}', tags: ['Scholarship Tracking'],
	summary: 'Get a scholarship batch tracking record (admin/personnel)',
	description: 'Returns archived tracking records and records associated with closed or archived offerings.',
	request: { params: ScholarshipTrackingParamsSchema },
	responses: { 200: jsonOk(ScholarshipTrackingResponseSchema), ...authResponses, 404: missingResponse },
});

export const createScholarshipTrackingRoute = createRoute({
	method: 'post', path: '/', tags: ['Scholarship Tracking'],
	summary: 'Create a scholarship batch tracking record (admin/personnel)',
	description: 'Requires a TES/TDP offering. Grant and academic year are derived from the linked program/offering; audit fields come from the authenticated user. Completed statuses require dates and incomplete statuses require null dates.',
	request: { body: jsonBody(CreateScholarshipTrackingSchema) },
	responses: { 201: jsonCreated(ScholarshipTrackingResponseSchema), ...authResponses, 400: malformedResponse, 404: missingResponse, 409: conflictResponse },
});

export const updateScholarshipTrackingRoute = createRoute({
	method: 'patch', path: '/{id}', tags: ['Scholarship Tracking'],
	summary: 'Update a scholarship batch tracking record (admin/personnel)',
	description: 'Only supplied operational fields change; offeringId is immutable. Status/date validation uses the merged record. Archived tracking records are read-only. Batch updates do not update individual payouts or liquidation transactions.',
	request: { params: ScholarshipTrackingParamsSchema, body: jsonBody(UpdateScholarshipTrackingSchema) },
	responses: { 200: jsonOk(ScholarshipTrackingResponseSchema), ...authResponses, 400: malformedResponse, 404: missingResponse, 409: conflictResponse },
});

export const deleteScholarshipTrackingRoute = createRoute({
	method: 'delete', path: '/{id}', tags: ['Scholarship Tracking'],
	summary: 'Archive a scholarship batch tracking record (admin only)',
	description: 'Archives without deleting historical data. Repeating the request succeeds with no content. The archived identity remains reserved.',
	middleware: [requireRole('admin')] as const,
	request: { params: ScholarshipTrackingParamsSchema },
	responses: { 204: deletedNoContent, ...authResponses, 404: missingResponse, 409: conflictResponse },
});

export const scholarshipTrackingRoute = new OpenAPIHono<AppEnv>({
	defaultHook: (result) => {
		if (!result.success) throw result.error;
	},
});

scholarshipTrackingRoute.use('/*', requireAuth, requireRole('personnel'));
scholarshipTrackingRoute.openapi(listScholarshipTrackingRoute, listScholarshipTracking);
scholarshipTrackingRoute.openapi(scholarshipTrackingSummaryRoute, getScholarshipTrackingSummary);
scholarshipTrackingRoute.openapi(getScholarshipTrackingRoute, getScholarshipTracking);
scholarshipTrackingRoute.openapi(createScholarshipTrackingRoute, createScholarshipTracking);
scholarshipTrackingRoute.openapi(updateScholarshipTrackingRoute, updateScholarshipTracking);
scholarshipTrackingRoute.openapi(deleteScholarshipTrackingRoute, deleteScholarshipTracking);
