import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { jsonBody, jsonCreated, jsonOk } from '@/lib/openapi-helpers';
import { conflict, forbidden, notFound, unauthorized, validationError } from '@/lib/openapi-responses';
import { requireAuth } from '@/middleware/require-auth';
import { requireRole } from '@/middleware/require-role';
import type { AppEnv } from '@/types/app';
import { createApplicationForm, getApplicationForm, getApplicationFormTemplates, listApplicationForms } from './application_forms.handler';
import { ApplicationFormParamsSchema, ApplicationFormResponseSchema, ApplicationFormTemplatesResponseSchema, ApplicationFormsQuerySchema, ApplicationFormsResponseSchema, CreateApplicationFormSchema } from './application_forms.schema';

export const listApplicationFormsRoute = createRoute({
	method: 'get', path: '/', tags: ['Application Forms'],
	summary: 'List published form versions for an offering, newest version first',
	request: { query: ApplicationFormsQuerySchema },
	responses: { 200: jsonOk(ApplicationFormsResponseSchema), 401: unauthorized, 404: notFound, 422: validationError },
});

export const getApplicationFormTemplatesRoute = createRoute({
	method: 'get', path: '/templates', tags: ['Application Forms'],
	summary: 'Get starter TES and TDP definitions',
	responses: { 200: jsonOk(ApplicationFormTemplatesResponseSchema), 401: unauthorized },
});

export const getApplicationFormRoute = createRoute({
	method: 'get', path: '/{id}', tags: ['Application Forms'],
	summary: 'Get a published application form version',
	request: { params: ApplicationFormParamsSchema },
	responses: { 200: jsonOk(ApplicationFormResponseSchema), 401: unauthorized, 404: notFound, 422: validationError },
});

export const createApplicationFormRoute = createRoute({
	method: 'post', path: '/', tags: ['Application Forms'],
	summary: 'Publish an immutable application form version (admin/personnel only)',
	request: { body: jsonBody(CreateApplicationFormSchema) },
	responses: { 201: jsonCreated(ApplicationFormResponseSchema), 400: { description: 'Malformed JSON request body' }, 401: unauthorized, 403: forbidden, 404: notFound, 409: conflict, 422: validationError },
});

export const applicationFormsRoute = new OpenAPIHono<AppEnv>({
	defaultHook: (result) => {
		if (!result.success) throw result.error;
	},
});
applicationFormsRoute.use('/*', requireAuth);
applicationFormsRoute.openapi(listApplicationFormsRoute, listApplicationForms);
applicationFormsRoute.openapi(getApplicationFormTemplatesRoute, getApplicationFormTemplates);
applicationFormsRoute.openapi(getApplicationFormRoute, getApplicationForm);
applicationFormsRoute.use('/*', requireRole('personnel'));
applicationFormsRoute.openapi(createApplicationFormRoute, createApplicationForm);
