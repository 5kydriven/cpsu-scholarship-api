import type { NewAddress, NewApplication, NewParent } from '@/db/schema';
import { Errors } from '@/lib/errors';
import { validateFormAnswers } from '@/lib/application-forms';
import type { ApplicationFormsRepo } from '@/repositories/application-forms.repo';
import type { ApplicationsRepo } from '@/repositories/applications';
import type { ParentsRepo } from '@/repositories/parents.repo';
import type { AddressesRepo } from '@/repositories/addresses.repo';
import type { StudentsRepo } from '@/repositories/students.repo';
import { hasRole, type UserRole } from '@/constants/roles';
import {
	finalApplicationStatuses,
	orderApplicationsByIds,
	toApplicationResponse,
	toApproveApplicationError,
	toCreateApplicationError,
} from '@/utils/application-helpers';

type ApplicationActor = { id: string; role: UserRole };

export const createApplicationsService = (
	applicationsRepo: ApplicationsRepo,
	parentsRepo: ParentsRepo,
	addressesRepo: AddressesRepo,
	studentsRepo: StudentsRepo,
	applicationFormsRepo: ApplicationFormsRepo,
) => ({
	async getById(id: string) {
		const application = await applicationsRepo.findById(id);
		if (!application) throw Errors.notFound('Application not found');
		return toApplicationResponse(application);
	},

	async delete(id: string) {
		const application = await applicationsRepo.delete(id);
		if (!application) throw Errors.notFound('Application not found');
	},

	async create(
		application: NewApplication,
		parents: Omit<NewParent, 'applicationId'>[],
		addresses: Omit<NewAddress, 'applicationId'>[],
		actor: ApplicationActor,
	) {
		if (!actor) throw Errors.unauthorized();
		if (actor.role === 'student') {
			const student = await studentsRepo.findByUserId(actor.id);
			if (!student || student.id !== application.studentId) {
				throw Errors.forbidden('application owner');
			}
		} else if (!hasRole(actor.role, 'personnel')) {
			throw Errors.forbidden('personnel');
		} else if (!await studentsRepo.findById(application.studentId)) {
			throw Errors.notFound('Student not found');
		}
		const offering = await applicationFormsRepo.findOffering(application.offeringId);
		if (!offering) throw Errors.notFound('Program offering not found');
		if (!offering.isActive || offering.isArchived) {
			throw Errors.conflict('This offering is not accepting applications');
		}
		const applicationPayload = { ...application };
		if (application.formVersionId) {
			const form = await applicationFormsRepo.findById(application.formVersionId);
			if (!form || form.offeringId !== application.offeringId) {
				throw Errors.validation([{ field: 'formVersionId', message: 'Select a published form version for this offering' }]);
			}
			applicationPayload.answers = validateFormAnswers(form.definition, application.answers ?? {});
			validateProgramApplication(form.programType, application, parents, addresses);
		} else {
			const forms = await applicationFormsRepo.listByOffering(application.offeringId);
			if (forms.length > 0) {
				throw Errors.validation([{ field: 'formVersionId', message: 'A published form version is required for this offering' }]);
			}
		}
		const result = await applicationsRepo
			.createIfOfferingOpen(applicationPayload)
			.catch((error) => {
				throw toCreateApplicationError(error);
			});
		if (result.type === 'missing') throw Errors.notFound('Program offering not found');
		if (result.type === 'closed') {
			throw Errors.conflict('This offering is not accepting applications');
		}
		const app = result.application;

		try {
			const parentPayloads = parents.map((p) => ({
				...p,
				applicationId: app.id,
			}));
			const addressPayloads = addresses.map((address) => ({
				...address,
				applicationId: app.id,
			}));

			if (parentPayloads.length > 0) await parentsRepo.createMany(parentPayloads);
			await addressesRepo.createMany(addressPayloads);
			const updatedStudent = await studentsRepo.updateSubmittedProfile(
				app.studentId,
				{
					name: buildFullName(application),
					firstName: application.firstName,
					lastName: application.lastName,
					middleName: application.middleName ?? null,
					extName: application.extName ?? null,
					courseId: application.courseId ?? null,
				},
			);

			if (!updatedStudent) {
				throw Errors.notFound('Student not found');
			}

			const createdApplication = await applicationsRepo.findById(app.id);
			if (!createdApplication) {
				throw Errors.internal('Created application could not be loaded');
			}

			return toApplicationResponse(createdApplication);
		} catch (error) {
			await applicationsRepo.delete(app.id);
			throw toCreateApplicationError(error);
		}
	},

	async accept(id: string, reviewedBy: string) {
		const application = await applicationsRepo.findById(id);
		if (!application) throw Errors.notFound('Application not found');

		if (finalApplicationStatuses.has(application.status)) {
			throw Errors.conflict(`Application is already ${application.status}`);
		}

		const reviewedAt = new Date().toISOString();
		const result = await applicationsRepo
			.approveMany([id], reviewedBy, reviewedAt)
			.catch((error) => {
				throw toApproveApplicationError(error);
			});

		if (result.type === 'missing') {
			throw Errors.notFound('Application not found');
		}

		if (result.type === 'final') {
			throw Errors.conflict(
				`Application is already ${result.applications[0].status}`,
			);
		}

		if (result.type === 'budget_exceeded') {
			throw Errors.conflict(
				"Approving this application would exceed the offering's total budget.",
			);
		}

		const [acceptedApplication] = result.applications;
		if (!acceptedApplication) {
			throw Errors.internal('Approved application could not be loaded');
		}

		return toApplicationResponse(acceptedApplication);
	},

	async acceptMany(ids: string[], reviewedBy: string) {
		const uniqueIds = [...new Set(ids)];
		const applications = await applicationsRepo.findManyByIds(uniqueIds);
		const applicationsById = new Map(
			applications.map((application) => [application.id, application]),
		);
		const missingIds = uniqueIds.filter((id) => !applicationsById.has(id));

		if (missingIds.length > 0) {
			throw Errors.notFound(`Applications not found: ${missingIds.join(', ')}`);
		}

		const finalApplications = orderApplicationsByIds(
			applications,
			uniqueIds,
		).filter((application) => finalApplicationStatuses.has(application.status));

		if (finalApplications.length > 0) {
			throw Errors.conflict(
				`Applications already finalized: ${finalApplications
					.map((application) => application.id)
					.join(', ')}`,
			);
		}

		const reviewedAt = new Date().toISOString();
		const result = await applicationsRepo
			.approveMany(uniqueIds, reviewedBy, reviewedAt)
			.catch((error) => {
				throw toApproveApplicationError(error);
			});

		if (result.type === 'missing') {
			throw Errors.notFound(
				`Applications not found: ${result.missingIds.join(', ')}`,
			);
		}

		if (result.type === 'final') {
			throw Errors.conflict(
				`Applications already finalized: ${result.applications
					.map((application) => application.id)
					.join(', ')}`,
			);
		}

		if (result.type === 'budget_exceeded') {
			throw Errors.conflict(
				"Approving this application would exceed the offering's total budget.",
			);
		}

		const orderedApplications = orderApplicationsByIds(
			result.applications,
			uniqueIds,
		);

		if (orderedApplications.length !== uniqueIds.length) {
			throw Errors.internal('Accepted applications could not be loaded');
		}

		return { data: orderedApplications.map(toApplicationResponse) };
	},

	async reject(id: string, reviewedBy: string) {
		const reviewedAt = new Date().toISOString();
		const result = await applicationsRepo.reject(id, reviewedBy, reviewedAt);

		if (result.type === 'missing') {
			throw Errors.notFound('Application not found');
		}

		if (result.type === 'final') {
			throw Errors.conflict(
				`Application is already ${result.application.status}`,
			);
		}

		if (!result.application) {
			throw Errors.internal('Rejected application could not be loaded');
		}

		return toApplicationResponse(result.application);
	},

	async update(id: string, application: Partial<NewApplication>) {
		const applicationToUpdate = await applicationsRepo.findById(id);
		if (!applicationToUpdate) throw Errors.notFound('Application not found');
		if (applicationToUpdate.formVersionId || application.formVersionId || application.answers) {
			throw Errors.conflict('Versioned submissions cannot be changed through the legacy update operation');
		}
		return applicationsRepo.update(id, application);
	},

	async listOffset(opts: {
		page: number;
		perPage: number;
		search?: string;
		sortField?: 'firstName' | 'lastName' | 'middleName' | 'createdAt';
		sortOrder?: 'asc' | 'desc';
	}) {
		const { rows, total } = await applicationsRepo.findManyOffset(opts);
		return { rows: rows.map(toApplicationResponse), total };
	},

	async listCursor(opts: {
		cursor: string | null;
		perPage: number;
		direction: 'next' | 'prev';
	}) {
		const { rows, ...meta } = await applicationsRepo.findManyCursor(opts);
		return { rows: rows.map(toApplicationResponse), ...meta };
	},
});

const validateProgramApplication = (
	programType: 'tes' | 'tdp',
	application: NewApplication,
	parents: Omit<NewParent, 'applicationId'>[],
	addresses: Omit<NewAddress, 'applicationId'>[],
) => {
	const permanentAddress = addresses.find((address) => address.type === 'permanent');
	const details: { field: string; message: string }[] = [];
	if (!permanentAddress) {
		details.push({ field: 'addresses', message: 'A permanent address is required' });
	}
	if (programType === 'tes') {
		if (!application.middleName?.trim()) {
			details.push({ field: 'middleName', message: 'TES requires a middle name; enter N/A when not applicable' });
		}
		if (!permanentAddress?.barangay?.trim()) {
			details.push({ field: 'addresses', message: 'TES requires a permanent barangay' });
		}
		const mother = parents.find((parent) => parent.type === 'mother');
		if (!mother?.firstName.trim() || !mother.lastName.trim()) {
			details.push({ field: 'parents', message: 'TES requires the mother\'s given name and maiden surname' });
		}
	}
	if (details.length > 0) throw Errors.validation(details);
};

const buildFullName = (
	application: Pick<
		NewApplication,
		'firstName' | 'lastName' | 'middleName' | 'extName'
	>,
) =>
	[
		application.firstName,
		application.middleName,
		application.lastName,
		application.extName,
	]
		.map((part) => part?.trim())
		.filter((part): part is string => !!part)
		.join(' ');

export type ApplicationsService = ReturnType<typeof createApplicationsService>;
