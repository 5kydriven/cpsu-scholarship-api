import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import {
	deletedNoContent,
	jsonBody,
	jsonCreated,
	jsonOk,
} from '@/lib/openapi-helpers';
import {
	conflict,
	forbidden,
	notFound,
	unauthorized,
} from '@/lib/openapi-responses';
import { CursorQuerySchema } from '@/lib/pagination';
import { requireAuth } from '@/middleware/require-auth';
import { requireRole } from '@/middleware/require-role';
import type { AppEnv } from '@/types/app';
import {
	EligibilitySuggestionRunDetailResponseSchema,
	EligibilitySuggestionRunParamsSchema,
	EligibilitySuggestionRunsResponseSchema,
} from './eligibility_suggestions.schema';
import {
	ProgramOfferingsOffsetQuerySchema,
	ProgramOfferingsOffsetResponseSchema,
	ProgramOfferingsCursorResponseSchema,
	ProgramOfferingParamsSchema,
	ProgramOfferingResponseSchema,
	CreateProgramOfferingSchema,
	UpdateProgramOfferingSchema,
} from './program_offerings.schema';
import {
	listProgramOfferings,
	listProgramOfferingsCursor,
	getProgramOffering,
	createProgramOffering,
	updateProgramOffering,
	deleteProgramOffering,
	generateEligibilitySuggestions,
	regenerateEligibilitySuggestions,
	getEligibilitySuggestionRun,
	listEligibilitySuggestionRuns,
} from './program_offerings.handler';

export const listProgramOfferingsRoute = createRoute({
	method: 'get',
	path: '/',
	tags: ['Program Offerings'],
	summary: 'List program offerings (offset pagination)',
	description: 'Admins and personnel can view all offerings, including inactive and archived offerings. Public and student requests only return active, non-archived offerings.',
	request: { query: ProgramOfferingsOffsetQuerySchema },
	responses: {
		200: jsonOk(ProgramOfferingsOffsetResponseSchema),
	},
});

export const listProgramOfferingsCursorRoute = createRoute({
	method: 'get',
	path: '/cursor',
	tags: ['Program Offerings'],
	summary: 'List program offerings (cursor pagination)',
	description: 'Admins and personnel can view all offerings, including inactive and archived offerings. Public and student requests only return active, non-archived offerings.',
	request: { query: CursorQuerySchema },
	responses: {
		200: jsonOk(ProgramOfferingsCursorResponseSchema),
	},
});

export const getProgramOfferingRoute = createRoute({
	method: 'get',
	path: '/{id}',
	tags: ['Program Offerings'],
	summary: 'Get program offering by ID',
	description: 'Admins and personnel can view inactive and archived offerings. Public and student requests can only access active, non-archived offerings.',
	request: { params: ProgramOfferingParamsSchema },
	responses: {
		200: jsonOk(ProgramOfferingResponseSchema),
		404: notFound,
	},
});

export const createProgramOfferingRoute = createRoute({
	method: 'post',
	path: '/',
	tags: ['Program Offerings'],
	summary: 'Create a program offering (admin/personnel only)',
	request: {
		body: jsonBody(CreateProgramOfferingSchema),
	},
	responses: {
		201: jsonCreated(ProgramOfferingResponseSchema),
		401: unauthorized,
		403: forbidden,
	},
});

export const updateProgramOfferingRoute = createRoute({
	method: 'put',
	path: '/{id}',
	tags: ['Program Offerings'],
	summary: 'Update a program offering (admin/personnel only)',
	request: {
		params: ProgramOfferingParamsSchema,
		body: jsonBody(UpdateProgramOfferingSchema),
	},
	responses: {
		200: jsonOk(ProgramOfferingResponseSchema),
		401: unauthorized,
		403: forbidden,
		404: notFound,
	},
});

export const deleteProgramOfferingRoute = createRoute({
	method: 'delete',
	path: '/{id}',
	tags: ['Program Offerings'],
	summary: 'Delete a program offering (admin/personnel only)',
	request: { params: ProgramOfferingParamsSchema },
	responses: {
		204: deletedNoContent,
		401: unauthorized,
		403: forbidden,
		404: notFound,
	},
});

export const generateEligibilitySuggestionsRoute = createRoute({
	method: 'post',
	path: '/{id}/eligibility-suggestions/generate',
	tags: ['Program Offerings'],
	summary:
		'Generate eligibility suggestions for an inactive offering (admin/personnel only)',
	description: 'Ranks every pending TES/TDP applicant, including zero-priority applicants, by priority count descending, creation date ascending, then application ID ascending. Categories are 4Ps, IP, and PWD. Ranks are continuous from 1. Returns all ranked applicants and moves them to under_review; approval and approval budget validation remain separate. One saved run per offering; use the recovery endpoint for runs affected by minimumPriorityCount: 1.',
	request: { params: ProgramOfferingParamsSchema },
	responses: {
		200: jsonOk(EligibilitySuggestionRunDetailResponseSchema),
		401: unauthorized,
		403: forbidden,
		404: notFound,
		409: conflict,
	},
});

export const regenerateEligibilitySuggestionsRoute = createRoute({
	method: 'post',
	path: '/{id}/eligibility-suggestions/runs/{runId}/regenerate',
	tags: ['Program Offerings'],
	summary: 'Recover a recommendation run affected by zero-priority filtering (admin/personnel only)',
	description: 'Requires an inactive offering and an existing run with minimumPriorityCount: 1. Atomically replaces that run in place, retaining its ID and refreshing generator, timestamp, criteria and suggestions. Ranks all current pending applicants plus previously recommended applicants still under_review. Finalized applications are excluded and never modified. Only pending applicants move to under_review. Returns the full ranking; approval and budget reservations remain separate. Returns 409 for an already recovered run or concurrent application/run changes; refresh state before retrying.',
	request: { params: EligibilitySuggestionRunParamsSchema },
	responses: {
		200: jsonOk(EligibilitySuggestionRunDetailResponseSchema),
		401: unauthorized,
		403: forbidden,
		404: notFound,
		409: conflict,
	},
});

export const listEligibilitySuggestionRunsRoute = createRoute({
	method: 'get',
	path: '/{id}/eligibility-suggestions/runs',
	tags: ['Program Offerings'],
	summary: 'List eligibility suggestion runs for an offering (admin/personnel only)',
	request: { params: ProgramOfferingParamsSchema },
	responses: {
		200: jsonOk(EligibilitySuggestionRunsResponseSchema),
		401: unauthorized,
		403: forbidden,
		404: notFound,
	},
});

export const getEligibilitySuggestionRunRoute = createRoute({
	method: 'get',
	path: '/{id}/eligibility-suggestions/runs/{runId}',
	tags: ['Program Offerings'],
	summary:
		'Get an eligibility suggestion run with ranked suggestions (admin/personnel only)',
	request: { params: EligibilitySuggestionRunParamsSchema },
	responses: {
		200: jsonOk(EligibilitySuggestionRunDetailResponseSchema),
		401: unauthorized,
		403: forbidden,
		404: notFound,
	},
});

export const programOfferingsRoute = new OpenAPIHono<AppEnv>();

programOfferingsRoute.openapi(listProgramOfferingsRoute, listProgramOfferings);
programOfferingsRoute.openapi(
	listProgramOfferingsCursorRoute,
	listProgramOfferingsCursor,
);
programOfferingsRoute.openapi(getProgramOfferingRoute, getProgramOffering);

programOfferingsRoute.use('/*', requireAuth, requireRole('personnel'));
programOfferingsRoute.openapi(
	generateEligibilitySuggestionsRoute,
	generateEligibilitySuggestions,
);
programOfferingsRoute.openapi(
	regenerateEligibilitySuggestionsRoute,
	regenerateEligibilitySuggestions,
);
programOfferingsRoute.openapi(
	listEligibilitySuggestionRunsRoute,
	listEligibilitySuggestionRuns,
);
programOfferingsRoute.openapi(
	getEligibilitySuggestionRunRoute,
	getEligibilitySuggestionRun,
);
programOfferingsRoute.openapi(
	createProgramOfferingRoute,
	createProgramOffering,
);
programOfferingsRoute.openapi(
	updateProgramOfferingRoute,
	updateProgramOffering,
);
programOfferingsRoute.openapi(
	deleteProgramOfferingRoute,
	deleteProgramOffering,
);
