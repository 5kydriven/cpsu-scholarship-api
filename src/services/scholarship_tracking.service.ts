import type { NewScholarshipTracking } from '@/db/schema';
import { Errors } from '@/lib/errors';
import type { CreateScholarshipTrackingInput, UpdateScholarshipTrackingInput } from '@/modules/scholarship_tracking/scholarship_tracking.schema';
import type { ScholarshipTrackingFilters, ScholarshipTrackingListOptions, ScholarshipTrackingRepo } from '@/repositories/scholarship_tracking.repo';

const validateStatusDates = (record: Partial<NewScholarshipTracking>) => {
	const pairs = [
		['billingStatus', 'dateBilled'],
		['payrollStatus', 'datePayrolled'],
		['stipendReleaseStatus', 'dateReleased'],
		['liquidationStatus', 'dateLiquidated'],
	] as const;
	const details = pairs.flatMap(([status, date]) => {
		const complete = record[status] ?? false;
		const hasDate = record[date] != null;
		if (complete === hasDate) return [];
		return [{
			field: date,
			message: complete
				? `${date} is required when ${status} is true`
				: `${date} must be null when ${status} is false`,
		}];
	});
	if (details.length) throw Errors.validation(details);
};

const translatePersistenceError = (error: unknown): never => {
	let current: unknown = error;
	const visited = new Set<unknown>();
	while (current && typeof current === 'object' && !visited.has(current)) {
		visited.add(current);
		const failure = current as { code?: unknown; cause?: unknown };
		if (failure.code === '23505') {
			throw Errors.conflict('A tracking record already exists for this offering, batch, semester, and type (including archived records)');
		}
		if (failure.code === '23503') {
			throw Errors.conflict('A referenced offering or staff account no longer exists');
		}
		if (failure.code === '23514') {
			throw Errors.validation([{ field: 'tracking', message: 'Tracking values are inconsistent; reload the record and check statuses, dates, semester, type, and administrative cost' }]);
		}
		current = failure.cause;
	}
	throw error;
};

export const createScholarshipTrackingService = (repo: ScholarshipTrackingRepo) => {
	const getById = async (id: string) => {
		const record = await repo.findById(id);
		if (!record) throw Errors.notFound('Scholarship tracking record not found');
		return record;
	};

	return {
		getById,
		listOffset: (options: ScholarshipTrackingListOptions) => repo.findManyOffset(options),
		summary: (filters: ScholarshipTrackingFilters) => repo.summary(filters),

		async create(input: CreateScholarshipTrackingInput, actorId: string) {
			const offering = await repo.findOffering(input.offeringId);
			if (!offering) throw Errors.notFound('Program Offering not found');
			if (!['TES', 'TDP'].includes(offering.scholarGrant?.trim().toUpperCase() ?? '')) {
				throw Errors.validation([{ field: 'offeringId', message: 'The offering must be associated with a TES or TDP scholarship program' }]);
			}
			validateStatusDates(input);
			try {
				const record = await repo.create({
					...input,
					batchNumber: input.batchNumber.trim(),
					createdBy: actorId,
					updatedBy: actorId,
				});
				if (!record) throw Errors.internal('Unable to create scholarship tracking record');
				return await getById(record.id);
			} catch (error) {
				return translatePersistenceError(error);
			}
		},

		async update(id: string, input: UpdateScholarshipTrackingInput, actorId: string) {
			const existing = await getById(id);
			if (existing.isArchived) throw Errors.conflict('Archived tracking records are read-only');
			validateStatusDates({ ...existing, ...input });
			try {
				const record = await repo.update(id, {
					...input,
					...(input.batchNumber === undefined ? {} : { batchNumber: input.batchNumber.trim() }),
					updatedBy: actorId,
				});
				if (!record) throw Errors.conflict('The tracking record is no longer editable; reload it');
				return await getById(id);
			} catch (error) {
				return translatePersistenceError(error);
			}
		},

		async archive(id: string, actorId: string) {
			const existing = await getById(id);
			if (existing.isArchived) return;
			try {
				const record = await repo.archive(id, actorId);
				if (!record) throw Errors.notFound('Scholarship tracking record not found');
			} catch (error) {
				translatePersistenceError(error);
			}
		},
	};
};

export type ScholarshipTrackingService = ReturnType<typeof createScholarshipTrackingService>;
