import z from 'zod';
import { FormDefinitionSchema } from '@/lib/application-forms';
import { UuidIdParamsSchema } from '@/lib/common-schemas';

export const ApplicationFormParamsSchema = UuidIdParamsSchema;
export const ApplicationFormsQuerySchema = z.object({ offeringId: z.uuid() });

export const CreateApplicationFormSchema = z.object({
	offeringId: z.uuid(),
	version: z.number().int().positive().max(2147483647),
	memoReference: z.string().trim().min(1).max(500).nullable().optional(),
	definition: FormDefinitionSchema,
});

export const ApplicationFormResponseSchema = z.object({
	id: z.uuid(),
	offeringId: z.uuid(),
	programType: z.enum(['tes', 'tdp']),
	version: z.number().int().positive(),
	memoReference: z.string().nullable(),
	definition: FormDefinitionSchema,
	publishedAt: z.string(),
	createdAt: z.string(),
});

export const ApplicationFormsResponseSchema = z.object({ data: ApplicationFormResponseSchema.array() });
export const ApplicationFormTemplatesResponseSchema = z.object({ tes: FormDefinitionSchema, tdp: FormDefinitionSchema });
