import type { NewParent } from '@/db/schema';
import { Errors } from '@/lib/errors';
import type { ApplicationsRepo } from '@/repositories/applications';
import type { ParentsRepo } from '@/repositories/parents.repo';

export const createParentsService = (
	parentsRepo: ParentsRepo,
	applicationsRepo: ApplicationsRepo,
) => {
	const requireEditableApplication = async (applicationId: string) => {
		const application = await applicationsRepo.findById(applicationId);
		if (!application) throw Errors.notFound('Application not found');
		if (application.formVersionId) {
			throw Errors.conflict('Versioned submission parents are read-only through standalone endpoints');
		}
	};

	return {
		async getById(id: string) {
			const parent = await parentsRepo.findById(id);
			if (!parent) throw Errors.notFound('Parent not found');
			return parent;
		},

		async create(parent: NewParent) {
			await requireEditableApplication(parent.applicationId);
			return await parentsRepo.create(parent);
		},

		async createMany(parents: NewParent[]) {
			for (const applicationId of new Set(parents.map((parent) => parent.applicationId))) {
				await requireEditableApplication(applicationId);
			}
			return await parentsRepo.createMany(parents);
		},

		async update(id: string, parent: Partial<NewParent>) {
			const parentToUpdate = await parentsRepo.findById(id);
			if (!parentToUpdate) throw Errors.notFound('Parent not found');
			if (parent.applicationId !== undefined && parent.applicationId !== parentToUpdate.applicationId) {
				throw Errors.conflict('A parent cannot be moved to another application');
			}
			await requireEditableApplication(parentToUpdate.applicationId);
			const updatedParent = await parentsRepo.update(id, parent);
			if (!updatedParent) throw Errors.notFound('Parent not found');
			return updatedParent;
		},

		async delete(id: string) {
			const existingParent = await parentsRepo.findById(id);
			if (!existingParent) throw Errors.notFound('Parent not found');
			await requireEditableApplication(existingParent.applicationId);
			const parent = await parentsRepo.delete(id);
			if (!parent) throw Errors.notFound('Parent not found');
		},

		async listOffset(opts: {
			page: number;
			perPage: number;
			search?: string;
			sortField?: 'firstName' | 'lastName' | 'middleName' | 'createdAt';
			sortOrder?: 'asc' | 'desc';
		}) {
			return parentsRepo.findManyOffset(opts);
		},

		async listCursor(opts: {
			cursor: string | null;
			perPage: number;
			direction: 'next' | 'prev';
		}) {
			return parentsRepo.findManyCursor(opts);
		},
	};
};

export type ParentsService = ReturnType<typeof createParentsService>;
