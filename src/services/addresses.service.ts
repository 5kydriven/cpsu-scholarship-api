import type { NewAddress } from '@/db/schema';
import { Errors } from '@/lib/errors';
import type { ApplicationsRepo } from '@/repositories/applications';
import type { AddressesRepo } from '@/repositories/addresses.repo';

export const createAddressesService = (
	addressesRepo: AddressesRepo,
	applicationsRepo: ApplicationsRepo,
) => {
	const requireEditableApplication = async (applicationId: string) => {
		const application = await applicationsRepo.findById(applicationId);
		if (!application) throw Errors.notFound('Application not found');
		if (application.formVersionId) {
			throw Errors.conflict('Versioned submission addresses are read-only through standalone endpoints');
		}
	};

	return {
		async getById(id: string) {
			const address = await addressesRepo.findById(id);
			if (!address) throw Errors.notFound('Address not found');
			return address;
		},

		async delete(id: string) {
			const existingAddress = await addressesRepo.findById(id);
			if (!existingAddress) throw Errors.notFound('Address not found');
			await requireEditableApplication(existingAddress.applicationId);
			const address = await addressesRepo.delete(id);
			if (!address) throw Errors.notFound('Address not found');
		},

		async create(address: NewAddress) {
			await requireEditableApplication(address.applicationId);
			return await addressesRepo.create(address);
		},

		async update(id: string, address: Partial<NewAddress>) {
			const addressToUpdate = await addressesRepo.findById(id);
			if (!addressToUpdate) throw Errors.notFound('Address not found');
			if (address.applicationId !== undefined && address.applicationId !== addressToUpdate.applicationId) {
				throw Errors.conflict('An address cannot be moved to another application');
			}
			await requireEditableApplication(addressToUpdate.applicationId);
			const updatedAddress = await addressesRepo.update(id, address);
			if (!updatedAddress) throw Errors.notFound('Address not found');
			return updatedAddress;
		},

		async listOffset(opts: {
			page: number;
			perPage: number;
			search?: string;
			sortField?:
				| 'province'
				| 'cityMunicipality'
				| 'barangay'
				| 'street'
				| 'createdAt';
			sortOrder?: 'asc' | 'desc';
		}) {
			return addressesRepo.findManyOffset(opts);
		},

		async listCursor(opts: {
			cursor: string | null;
			perPage: number;
			direction: 'next' | 'prev';
		}) {
			return addressesRepo.findManyCursor(opts);
		},
	};
};

export type AddressesService = ReturnType<typeof createAddressesService>;
