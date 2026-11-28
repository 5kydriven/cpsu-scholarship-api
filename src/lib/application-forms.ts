import z from 'zod';
import { Errors } from '@/lib/errors';

const fieldKeySchema = z
	.string()
	.regex(/^[a-z][a-zA-Z0-9]{0,63}$/)
	.refine((key) => !['constructor', 'prototype'].includes(key), {
		message: 'Reserved field key',
	});

const formFieldSchema = z
	.object({
		key: fieldKeySchema,
		label: z.string().trim().min(1).max(200),
		type: z.enum(['text', 'boolean', 'select']),
		required: z.boolean(),
		options: z.array(z.string().trim().min(1).max(200)).min(1).max(100).optional(),
	})
	.strict()
	.superRefine((field, ctx) => {
		if (
			['fourPsId', 'pwdId', 'ipId', 'indigenousPeopleGroup'].includes(field.key) &&
			field.type === 'boolean'
		) {
			ctx.addIssue({
				code: 'custom',
				path: ['type'],
				message: `${field.key} must use a text or select field`,
			});
		}
		if (field.type === 'select' && !field.options) {
			ctx.addIssue({ code: 'custom', path: ['options'], message: 'Select fields require options' });
		}
		if (field.type !== 'select' && field.options) {
			ctx.addIssue({ code: 'custom', path: ['options'], message: 'Only select fields accept options' });
		}
		if (field.options && new Set(field.options).size !== field.options.length) {
			ctx.addIssue({ code: 'custom', path: ['options'], message: 'Options must be unique' });
		}
	});

export const FormDefinitionSchema = z
	.object({
		programType: z.enum(['tes', 'tdp']),
		fields: z.array(formFieldSchema).max(100),
		instructions: z.string().max(10000).optional(),
		exportColumns: z.array(z.object({
			key: fieldKeySchema,
			header: z.string().trim().min(1).max(200),
		}).strict()).max(150),
	})
	.strict()
	.superRefine((definition, ctx) => {
		for (const collection of ['fields', 'exportColumns'] as const) {
			const keys = new Set<string>();
			definition[collection].forEach((entry, index) => {
				if (keys.has(entry.key)) {
					ctx.addIssue({ code: 'custom', path: [collection, index, 'key'], message: 'Keys must be unique' });
				}
				keys.add(entry.key);
			});
		}
	});

export const FormAnswersSchema = z.record(
	fieldKeySchema,
	z.union([z.string().max(10000), z.boolean(), z.null()]),
);

export type FormDefinition = z.infer<typeof FormDefinitionSchema>;
export type FormAnswers = z.infer<typeof FormAnswersSchema>;

export const validateFormAnswers = (
	definition: FormDefinition,
	answers: FormAnswers,
): FormAnswers => {
	const parsedAnswers = FormAnswersSchema.parse(answers);
	const errors: { field: string; message: string }[] = [];
	const fieldsByKey = new Map(definition.fields.map((field) => [field.key, field]));

	for (const key of Object.keys(parsedAnswers)) {
		if (!fieldsByKey.has(key)) {
			errors.push({ field: `answers.${key}`, message: 'Field is not part of this form version' });
		}
	}

	for (const field of definition.fields) {
		const value = parsedAnswers[field.key];
		const missing = value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
		if (missing) {
			if (field.required) errors.push({ field: `answers.${field.key}`, message: `${field.label} is required` });
			continue;
		}
		if (field.type === 'boolean' && typeof value !== 'boolean') {
			errors.push({ field: `answers.${field.key}`, message: `${field.label} must be a boolean` });
		} else if (field.type !== 'boolean' && typeof value !== 'string') {
			errors.push({ field: `answers.${field.key}`, message: `${field.label} must be text` });
		} else if (field.type === 'select' && typeof value === 'string' && !field.options?.includes(value)) {
			errors.push({ field: `answers.${field.key}`, message: `${field.label} must be one of the allowed options` });
		}
	}

	if (errors.length > 0) throw Errors.validation(errors);
	return parsedAnswers;
};

export const DEFAULT_FORM_DEFINITIONS: Record<'tes' | 'tdp', FormDefinition> = {
	tes: {
		programType: 'tes',
		instructions: 'Complete your TES applicant information. For your mother\'s name, enter her maiden name. Leave optional identifiers blank when they do not apply.',
		fields: [
			{ key: 'lrn', label: 'LRN', type: 'text', required: true },
			{ key: 'philSysId', label: 'PhilSys ID', type: 'text', required: false },
			{ key: 'fourPsId', label: '4Ps ID', type: 'text', required: false },
			{ key: 'pwdId', label: 'PWD ID', type: 'text', required: false },
			{ key: 'ipId', label: 'IP ID', type: 'text', required: false },
			{ key: 'region', label: 'Permanent address region code', type: 'text', required: true },
			{
				key: 'disabilityType', label: 'Disability type', type: 'select', required: false,
				options: ['NO', 'Communication Disability', 'Disability due to Chronic Illness', 'Learning Disability', 'Intellectual Disability', 'Orthopedic Disability', 'Physical Disability', 'Hearing Disability', 'Visual Disability', 'Cancer', 'Mental/ Psychosocial Disability'],
			},
			{ key: 'soloParentDependent', label: 'Dependent / Child of Solo Parent', type: 'boolean', required: true },
			{ key: 'firstGenerationCollegeStudent', label: 'First-generation college student', type: 'boolean', required: false },
			{ key: 'indigenousPeopleGroup', label: 'Indigenous people group', type: 'text', required: false },
		],
		exportColumns: [
			{ key: 'sequenceNumber', header: 'SEQ' },
			{ key: 'studentNumber', header: 'STUDENT ID' },
			{ key: 'lrn', header: 'LRN' },
			{ key: 'philSysId', header: 'PHILSYS ID number' },
			{ key: 'fourPsId', header: '4PS ID number' },
			{ key: 'lastName', header: 'LAST NAME' },
			{ key: 'firstName', header: 'GIVEN NAME' },
			{ key: 'extName', header: 'EXT. NAME' },
			{ key: 'middleName', header: 'MIDDLE NAME' },
			{ key: 'gender', header: 'SEX' },
			{ key: 'birthdate', header: 'BIRTHDATE' },
			{ key: 'courseName', header: 'COMPLETE PROGRAM NAME' },
			{ key: 'yearLevel', header: 'YEAR LEVEL' },
			{ key: 'fatherLastName', header: "FATHER'S LAST NAME" },
			{ key: 'fatherFirstName', header: "FATHER'S GIVEN NAME" },
			{ key: 'fatherMiddleName', header: "FATHER'S MIDDLE NAME" },
			{ key: 'motherMaidenLastName', header: "MOTHER'S MAIDEN LAST NAME" },
			{ key: 'motherFirstName', header: "MOTHER'S GIVEN NAME" },
			{ key: 'motherMiddleName', header: "MOTHER'S MAIDEN MIDDLE NAME" },
			{ key: 'streetBarangay', header: 'STREET & BARANGAY' },
			{ key: 'cityMunicipality', header: 'CITY/MUNICIPALITY' },
			{ key: 'province', header: 'PROVINCE' },
			{ key: 'region', header: 'REGION' },
			{ key: 'zipCode', header: 'ZIPCODE' },
			{ key: 'contactNumber', header: 'CONTACT NUMBER' },
			{ key: 'email', header: 'EMAIL ADDRESS' },
			{ key: 'disabilityType', header: 'DISABILITY TYPE (if Applicable)' },
			{ key: 'soloParentDependent', header: 'Dependent / Child of Solo Parent' },
			{ key: 'firstGenerationCollegeStudent', header: 'First-generation college student' },
			{ key: 'indigenousPeopleGroup', header: 'INDIGENOUS PEOPLE GROUP' },
		],
	},
	tdp: {
		programType: 'tdp',
		instructions: 'Complete your TDP applicant information using your current student, course, contact, and permanent address details.',
		fields: [
			{ key: 'fourPsId', label: '4Ps ID', type: 'text', required: false },
			{ key: 'pwdId', label: 'PWD ID', type: 'text', required: false },
			{ key: 'ipId', label: 'IP ID', type: 'text', required: false },
			{ key: 'indigenousPeopleGroup', label: 'Indigenous people group', type: 'text', required: false },
		],
		exportColumns: [
			{ key: 'sequenceNumber', header: 'SEQ' },
			{ key: 'heiName', header: 'HEI NAME' },
			{ key: 'heiUii', header: 'HEI UII' },
			{ key: 'awardNumber', header: 'AWARD NO' },
			{ key: 'externalApplicationId', header: 'APP ID' },
			{ key: 'batch', header: 'BATCH' },
			{ key: 'studentNumber', header: 'STUDENT ID' },
			{ key: 'lastName', header: 'LAST NAME' },
			{ key: 'firstName', header: 'FIRST NAME' },
			{ key: 'extName', header: 'EXT. NAME' },
			{ key: 'middleName', header: 'MIDDLE NAME' },
			{ key: 'gender', header: 'SEX' },
			{ key: 'birthdate', header: 'BIRTHDATE' },
			{ key: 'courseName', header: 'COURSE/PROGRAM ENROLLED' },
			{ key: 'yearLevel', header: 'YEAR LEVEL' },
			{ key: 'contactNumber', header: 'CONTACT NO.' },
			{ key: 'email', header: 'EMAIL ADD.' },
			{ key: 'cityMunicipality', header: 'CITY' },
			{ key: 'province', header: 'PROVINCE' },
			{ key: 'zipCode', header: 'ZIPCODE' },
		],
	},
};
