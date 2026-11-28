import z from 'zod';
import { APPLICATION_YEAR_LEVELS } from '@/constants/year-level';
import { applications } from '@/db/schema';
import { FormAnswersSchema } from '@/lib/application-forms';
import { courseSelectSchema } from '../courses/courses.schema';
import {
	parentInsertSchema,
	parentSelectSchema,
} from '../parents/parents.schema';
import { ProgramOfferingResponseSchema } from '../program_offerings/program_offerings.schema';
import {
	AddressInsertSchema,
	AddressSelectSchema,
} from '../addresses/addresses.schema';
import {
	createCursorResponseSchema,
	createOffsetResponseSchema,
	generatedFields,
	UuidIdParamsSchema,
} from '@/lib/common-schemas';
import { createInsertSchema, createSelectSchema } from '@/lib/drizzle-zod';
import { OffsetQuerySchema } from '@/lib/pagination';

export const ApplicationsParamsSchema = UuidIdParamsSchema;

export const acceptApplicationsBodySchema = z.object({
	ids: z
		.uuid()
		.array()
		.min(1)
		.openapi({
			description: 'Application IDs to accept',
			example: [
				'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
				'b2c3d4e5-f6a7-8901-bcde-f23456789012',
			],
		}),
});

const applicationSchemaExamples = {
	id: (schema: any) =>
		schema.openapi({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' }),
	studentId: (schema: any) =>
		schema.openapi({ example: 'b2c3d4e5-f6a7-8901-bcde-f23456789012' }),
	offeringId: (schema: any) =>
		schema.openapi({ example: 'c3d4e5f6-a7b8-9012-cdef-345678901234' }),
	courseId: (schema: any) =>
		schema.openapi({ example: 'd4e5f6a7-b8c9-0123-defa-456789012345' }),
	firstName: (schema: any) => schema.openapi({ example: 'Maria' }),
	lastName: (schema: any) => schema.openapi({ example: 'Santos' }),
	middleName: (schema: any) => schema.openapi({ example: 'Reyes' }),
	extName: (schema: any) => schema.openapi({ example: 'Jr.' }),
	gender: (schema: any) => schema.openapi({ example: 'female' }),
	birthdate: (schema: any) => schema.openapi({ example: '2005-08-14' }),
	yearLevel: (schema: any) => schema.openapi({ example: '2' }),
	gwa: (schema: any) => schema.openapi({ example: '1.75' }),
	citizenship: (schema: any) => schema.openapi({ example: 'Filipino' }),
	birthplace: (schema: any) => schema.openapi({ example: 'San Carlos City' }),
	email: (schema: any) =>
		schema.openapi({ example: 'maria.santos@example.com' }),
	numberOfSiblings: (schema: any) => schema.openapi({ example: '3' }),
	contactNumber: (schema: any) => schema.openapi({ example: '+639171234567' }),
	schoolSector: (schema: any) => schema.openapi({ example: 'public' }),
	status: (schema: any) => schema.openapi({ example: 'pending' }),
	schoolName: (schema: any) =>
		schema.openapi({ example: 'Central Philippines State University' }),
	schoolAddress: (schema: any) =>
		schema.openapi({ example: 'San Carlos City, Negros Occidental' }),
	otherFinancialAssistance: (schema: any) =>
		schema.openapi({ example: 'Barangay scholarship' }),
	pwdUrl: (schema: any) =>
		schema.openapi({ example: 'applications/a1b2c3/pwd-certificate.pdf' }),
	ipUrl: (schema: any) =>
		schema.openapi({ example: 'applications/a1b2c3/ip-certificate.pdf' }),
	fourPsUrl: (schema: any) =>
		schema.openapi({ example: 'applications/a1b2c3/fourps-certificate.pdf' }),
	documentUrl: (schema: any) =>
		schema.openapi({
			example: [
				'applications/a1b2c3/document-1.pdf',
				'applications/a1b2c3/document-2.pdf',
			],
		}),
	yearLevelAtApproval: (schema: any) =>
		schema.openapi({ example: '3' }),
	expectedGraduationSy: (schema: any) =>
		schema.openapi({ example: '2025-2026' }),
	maxPayoutSy: (schema: any) => schema.openapi({ example: '2025-2026' }),
	createdAt: (schema: any) =>
		schema.openapi({ example: '2026-05-09T12:00:00.000Z' }),
	updatedAt: (schema: any) =>
		schema.openapi({ example: '2026-05-09T12:00:00.000Z' }),
};

export const applicationSelectSchema = createSelectSchema(
	applications,
	applicationSchemaExamples,
).extend({ answers: FormAnswersSchema });

const applicationAddressInputSchema = AddressInsertSchema.omit({
	applicationId: true,
});

const applicationParentInputSchema = parentInsertSchema.omit({
	applicationId: true,
});

export const applicationWithRelationsSchema = applicationSelectSchema
	.extend({
		addresses: AddressSelectSchema.array(),
		parents: parentSelectSchema.array(),
		offering: ProgramOfferingResponseSchema,
		course: courseSelectSchema.nullable(),
	})
	.omit({
		offeringId: true,
		courseId: true,
	});

export const acceptApplicationsResponseSchema = z.object({
	data: applicationWithRelationsSchema.array(),
});

export const ApplicationsOffsetResponseSchema =
	createOffsetResponseSchema(applicationWithRelationsSchema);

export const ApplicationsCursorResponseSchema =
	createCursorResponseSchema(applicationWithRelationsSchema);

export const ApplicationsOffsetQuerySchema = OffsetQuerySchema.extend({
	search: z.string().optional().openapi({ example: 'Maria Santos' }),
	sort: z
		.enum(['firstName', 'lastName', 'middleName', 'createdAt'])
		.default('createdAt')
		.openapi({ example: 'createdAt' }),
	order: z.enum(['asc', 'desc']).default('desc').openapi({ example: 'desc' }),
});

const applicationBaseInsertSchema = createInsertSchema(
	applications,
	applicationSchemaExamples,
)
	.omit({
		...generatedFields,
		status: true,
		reviewedBy: true,
		reviewedAt: true,
		yearLevelAtApproval: true,
		expectedGraduationSy: true,
		maxPayoutSy: true,
		formVersionId: true,
		answers: true,
	})
	.extend({
		yearLevel: z.enum(APPLICATION_YEAR_LEVELS).openapi({ example: '2' }),
		documentUrl: z
			.string()
			.array()
			.optional()
			.nullable()
			.openapi({
				example: [
					'applications/a1b2c3/document-1.pdf',
					'applications/a1b2c3/document-2.pdf',
				],
			}),
		addresses: applicationAddressInputSchema.array().min(1).max(2).openapi({
			description:
				'At least one and at most two address records are required for the application',
		}),
		parents: applicationParentInputSchema.array().min(1).max(2).openapi({
			description:
				'At least one and at most two parent or guardian records are required for the application',
		}),
	});

const legacyApplicationInsertSchema = applicationBaseInsertSchema.extend({
	gwa: z.string(),
	citizenship: z.string(),
	birthplace: z.string(),
	numberOfSiblings: z.string(),
	schoolSector: z.string(),
	schoolName: z.string(),
	schoolAddress: z.string(),
}).strict();

export const versionedApplicationInsertSchema = applicationBaseInsertSchema.extend({
	formVersionId: z.uuid(),
	answers: FormAnswersSchema,
	courseId: z.uuid(),
	firstName: z.string().trim().min(1),
	lastName: z.string().trim().min(1),
	gender: z.enum(['male', 'female']),
	birthdate: z.iso.date(),
	email: z.email(),
	contactNumber: z.string().trim().min(1),
	parents: applicationParentInputSchema.partial({
		vitalStatus: true,
		occupation: true,
		monthlyIncome: true,
	}).extend({
		firstName: z.string().trim().min(1),
		lastName: z.string().trim().min(1),
	}).array().max(2).default([]),
	addresses: applicationAddressInputSchema.partial({ barangay: true }).extend({
		province: z.string().trim().min(1),
		cityMunicipality: z.string().trim().min(1),
		zipCode: z.string().trim().min(1),
	}).array().min(1).max(2),
});

export const applicationInsertSchema = z.union([
	versionedApplicationInsertSchema,
	legacyApplicationInsertSchema,
]);

export type CreateApplicationInput = z.infer<typeof applicationInsertSchema>;
