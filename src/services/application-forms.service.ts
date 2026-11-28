import { FormDefinitionSchema, type FormDefinition } from '@/lib/application-forms';
import { Errors } from '@/lib/errors';
import type { ApplicationFormsRepo } from '@/repositories/application-forms.repo';

const isUniqueViolation = (error: unknown): boolean => {
	if (typeof error !== 'object' || error === null) return false;
	if ('code' in error && error.code === '23505') return true;
	return 'cause' in error && error.cause !== error && isUniqueViolation(error.cause);
};

export const createApplicationFormsService = (repo: ApplicationFormsRepo) => ({
	async getById(id: string) {
		const form = await repo.findById(id);
		if (!form) throw Errors.notFound('Application form version not found');
		return form;
	},

	async listByOffering(offeringId: string) {
		const offering = await repo.findOffering(offeringId);
		if (!offering) throw Errors.notFound('Program offering not found');
		return { data: await repo.listByOffering(offeringId) };
	},

	async create(input: {
		offeringId: string;
		version: number;
		memoReference?: string | null;
		definition: FormDefinition;
	}) {
		const definition = FormDefinitionSchema.parse(input.definition);
		const result = await repo.create({
			offeringId: input.offeringId,
			version: input.version,
			memoReference: input.memoReference ?? null,
			programType: definition.programType,
			definition,
		}).catch((error: unknown) => {
			if (isUniqueViolation(error)) {
				throw Errors.conflict('This offering already has that form version');
			}
			throw error;
		});
		if (result.type === 'missing') throw Errors.notFound('Program offering not found');
		if (result.type === 'archived') throw Errors.conflict('Archived offerings are read-only');
		if (result.type === 'program_type_conflict') {
			throw Errors.conflict('All form versions for an offering must use the same program type');
		}
		return result.form;
	},
});

export type ApplicationFormsService = ReturnType<typeof createApplicationFormsService>;
