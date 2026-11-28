import type { RouteHandler } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { DEFAULT_FORM_DEFINITIONS } from '@/lib/application-forms';
import { createApplicationFormsRepo } from '@/repositories/application-forms.repo';
import { createApplicationFormsService } from '@/services/application-forms.service';
import type { AppEnv } from '@/types/app';
import type { createApplicationFormRoute, getApplicationFormRoute, getApplicationFormTemplatesRoute, listApplicationFormsRoute } from './application_forms.route';

const getApplicationFormsService = (c: Context<AppEnv>) =>
	createApplicationFormsService(createApplicationFormsRepo(c.get('db')));

export const listApplicationForms: RouteHandler<typeof listApplicationFormsRoute, AppEnv> = async (c) => {
	const { offeringId } = c.req.valid('query');
	return c.json(await getApplicationFormsService(c).listByOffering(offeringId), 200);
};

export const getApplicationForm: RouteHandler<typeof getApplicationFormRoute, AppEnv> = async (c) => {
	const { id } = c.req.valid('param');
	return c.json(await getApplicationFormsService(c).getById(id), 200);
};

export const createApplicationForm: RouteHandler<typeof createApplicationFormRoute, AppEnv> = async (c) =>
	c.json(await getApplicationFormsService(c).create(c.req.valid('json')), 201);

export const getApplicationFormTemplates: RouteHandler<typeof getApplicationFormTemplatesRoute, AppEnv> = async (c) =>
	c.json(DEFAULT_FORM_DEFINITIONS, 200);
