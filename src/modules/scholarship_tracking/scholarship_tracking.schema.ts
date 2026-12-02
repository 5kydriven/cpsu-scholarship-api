import { z } from '@hono/zod-openapi';
import { createOffsetResponseSchema, UuidIdParamsSchema } from '@/lib/common-schemas';
import { OffsetQuerySchema } from '@/lib/pagination';

const batchNumberSchema = z.string().trim().min(1).max(100).openapi({ example: '13.1' });
const trackingTypeSchema = z.enum(['New', 'Continuing']);
const semesterSchema = z.number().int().min(1).max(2);
const dateSchema = z.iso.date().openapi({ example: '2026-10-12' });
const moneySchema = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, 'Use a nonnegative decimal string with at most 10 integer digits and 2 decimal places').openapi({ example: '1250.00' });

const operationalFields = {
	batchNumber: batchNumberSchema,
	type: trackingTypeSchema.nullable().optional(),
	semester: semesterSchema,
	billingStatus: z.boolean().optional(),
	dateBilled: dateSchema.nullable().optional(),
	payrollStatus: z.boolean().optional(),
	datePayrolled: dateSchema.nullable().optional(),
	stipendReleaseStatus: z.boolean().optional(),
	dateReleased: dateSchema.nullable().optional(),
	administrativeCost: moneySchema.nullable().optional(),
	prDate: dateSchema.nullable().optional(),
	prArrived: z.boolean().optional(),
	liquidationStatus: z.boolean().optional(),
	dateLiquidated: dateSchema.nullable().optional(),
};

export const ScholarshipTrackingParamsSchema = UuidIdParamsSchema;

export const CreateScholarshipTrackingSchema = z.strictObject({
	offeringId: z.uuid(),
	...operationalFields,
});

export const UpdateScholarshipTrackingSchema = z.strictObject(operationalFields)
	.partial()
	.refine((value) => Object.keys(value).length > 0, {
		message: 'At least one tracking field is required',
	});

export const ScholarshipTrackingResponseSchema = z.object({
	id: z.uuid(),
	offeringId: z.uuid(),
	scholarshipProgramId: z.uuid().nullable(),
	scholarGrant: z.string().nullable(),
	academicYear: z.string(),
	batchNumber: batchNumberSchema,
	type: trackingTypeSchema.nullable(),
	semester: semesterSchema,
	billingStatus: z.boolean(),
	dateBilled: dateSchema.nullable(),
	payrollStatus: z.boolean(),
	datePayrolled: dateSchema.nullable(),
	stipendReleaseStatus: z.boolean(),
	dateReleased: dateSchema.nullable(),
	administrativeCost: moneySchema.nullable(),
	prDate: dateSchema.nullable(),
	prArrived: z.boolean(),
	liquidationStatus: z.boolean(),
	dateLiquidated: dateSchema.nullable(),
	isArchived: z.boolean(),
	createdAt: z.string(),
	updatedAt: z.string(),
	createdBy: z.string(),
	updatedBy: z.string(),
});

const booleanQuerySchema = z.enum(['true', 'false']).transform((value) => value === 'true');

export const ScholarshipTrackingFiltersSchema = z.object({
	scholarGrant: z.enum(['TES', 'TDP']).optional(),
	scholarshipProgramId: z.uuid().optional(),
	offeringId: z.uuid().optional(),
	batchNumber: batchNumberSchema.optional(),
	academicYear: z.string().trim().min(1).max(100).optional(),
	semester: z.coerce.number().int().min(1).max(2).optional(),
	type: z.enum(['New', 'Continuing', 'null']).transform((value) => value === 'null' ? null : value).optional(),
	billingStatus: booleanQuerySchema.optional(),
	payrollStatus: booleanQuerySchema.optional(),
	stipendReleaseStatus: booleanQuerySchema.optional(),
	liquidationStatus: booleanQuerySchema.optional(),
	prArrived: booleanQuerySchema.optional(),
	isArchived: booleanQuerySchema.default(false),
	search: z.string().trim().max(200).optional(),
});

export const ScholarshipTrackingQuerySchema = OffsetQuerySchema.extend(ScholarshipTrackingFiltersSchema.shape).extend({
	sort: z.enum(['createdAt', 'updatedAt', 'batchNumber', 'semester', 'academicYear', 'dateBilled', 'datePayrolled', 'dateReleased', 'dateLiquidated', 'administrativeCost']).default('createdAt'),
	order: z.enum(['asc', 'desc']).default('desc'),
});

export const ScholarshipTrackingOffsetResponseSchema = createOffsetResponseSchema(ScholarshipTrackingResponseSchema);

export const ScholarshipTrackingSummaryResponseSchema = z.object({
	total: z.number().int().min(0),
	billed: z.number().int().min(0),
	payrolled: z.number().int().min(0),
	released: z.number().int().min(0),
	liquidated: z.number().int().min(0),
	prArrived: z.number().int().min(0),
	administrativeCost: z.string().openapi({ example: '1250.00' }),
});

export const ScholarshipTrackingErrorSchema = z.object({
	error: z.object({
		code: z.string(),
		message: z.string(),
		details: z.array(z.object({ field: z.string().optional(), message: z.string() })),
	}),
});

export type CreateScholarshipTrackingInput = z.infer<typeof CreateScholarshipTrackingSchema>;
export type UpdateScholarshipTrackingInput = z.infer<typeof UpdateScholarshipTrackingSchema>;
