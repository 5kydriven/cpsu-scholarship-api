import { and, asc, count, desc, eq, getTableColumns, ilike, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { Db } from '@/db';
import { programOfferings, scholarshipPrograms, scholarshipTracking, type NewScholarshipTracking } from '@/db/schema';

export type ScholarshipTrackingFilters = {
	scholarGrant?: 'TES' | 'TDP';
	scholarshipProgramId?: string;
	offeringId?: string;
	batchNumber?: string;
	academicYear?: string;
	semester?: number;
	type?: 'New' | 'Continuing' | null;
	billingStatus?: boolean;
	payrollStatus?: boolean;
	stipendReleaseStatus?: boolean;
	liquidationStatus?: boolean;
	prArrived?: boolean;
	isArchived?: boolean;
	search?: string;
};

export type ScholarshipTrackingSortField =
	| 'createdAt'
	| 'updatedAt'
	| 'batchNumber'
	| 'semester'
	| 'academicYear'
	| 'dateBilled'
	| 'datePayrolled'
	| 'dateReleased'
	| 'dateLiquidated'
	| 'administrativeCost';

export type ScholarshipTrackingListOptions = ScholarshipTrackingFilters & {
	page: number;
	perPage: number;
	sortField?: ScholarshipTrackingSortField;
	sortOrder?: 'asc' | 'desc';
};

const selection = {
	...getTableColumns(scholarshipTracking),
	scholarshipProgramId: programOfferings.scholarshipProgramId,
	scholarGrant: scholarshipPrograms.name,
	academicYear: programOfferings.schoolYear,
};

const getConditions = (filters: ScholarshipTrackingFilters) => {
	const conditions: SQL[] = [eq(scholarshipTracking.isArchived, filters.isArchived ?? false)];
	if (filters.offeringId) conditions.push(eq(scholarshipTracking.offeringId, filters.offeringId));
	if (filters.scholarshipProgramId) conditions.push(eq(programOfferings.scholarshipProgramId, filters.scholarshipProgramId));
	if (filters.scholarGrant) conditions.push(eq(sql<string>`upper(trim(${scholarshipPrograms.name}))`, filters.scholarGrant));
	if (filters.batchNumber) conditions.push(eq(sql<string>`lower(${scholarshipTracking.batchNumber})`, filters.batchNumber.toLowerCase()));
	if (filters.academicYear) conditions.push(eq(programOfferings.schoolYear, filters.academicYear));
	if (filters.semester !== undefined) conditions.push(eq(scholarshipTracking.semester, filters.semester));
	if (filters.type === null) conditions.push(isNull(scholarshipTracking.type));
	else if (filters.type !== undefined) conditions.push(eq(scholarshipTracking.type, filters.type));
	for (const field of ['billingStatus', 'payrollStatus', 'stipendReleaseStatus', 'liquidationStatus', 'prArrived'] as const) {
		if (filters[field] !== undefined) conditions.push(eq(scholarshipTracking[field], filters[field]));
	}
	if (filters.search) {
		const pattern = `%${filters.search}%`;
		conditions.push(or(
			ilike(scholarshipTracking.batchNumber, pattern),
			ilike(scholarshipTracking.type, pattern),
			ilike(programOfferings.schoolYear, pattern),
			ilike(scholarshipPrograms.name, pattern),
		)!);
	}
	return and(...conditions);
};

export const createScholarshipTrackingRepo = (db: Db) => ({
	findById: (id: string) => db
		.select(selection)
		.from(scholarshipTracking)
		.innerJoin(programOfferings, eq(scholarshipTracking.offeringId, programOfferings.id))
		.leftJoin(scholarshipPrograms, eq(programOfferings.scholarshipProgramId, scholarshipPrograms.id))
		.where(eq(scholarshipTracking.id, id))
		.limit(1)
		.then((rows) => rows.at(0) ?? null),

	findOffering: (id: string) => db
		.select({
			id: programOfferings.id,
			scholarshipProgramId: programOfferings.scholarshipProgramId,
			scholarGrant: scholarshipPrograms.name,
			academicYear: programOfferings.schoolYear,
		})
		.from(programOfferings)
		.leftJoin(scholarshipPrograms, eq(programOfferings.scholarshipProgramId, scholarshipPrograms.id))
		.where(eq(programOfferings.id, id))
		.limit(1)
		.then((rows) => rows.at(0) ?? null),

	create: (data: NewScholarshipTracking) => db
		.insert(scholarshipTracking)
		.values(data)
		.returning()
		.then((rows) => rows.at(0) ?? null),

	update: (id: string, data: Partial<NewScholarshipTracking>) => db
		.update(scholarshipTracking)
		.set({ ...data, updatedAt: new Date().toISOString() })
		.where(and(eq(scholarshipTracking.id, id), eq(scholarshipTracking.isArchived, false)))
		.returning()
		.then((rows) => rows.at(0) ?? null),

	archive: (id: string, actorId: string) => db
		.update(scholarshipTracking)
		.set({ isArchived: true, updatedBy: actorId, updatedAt: new Date().toISOString() })
		.where(eq(scholarshipTracking.id, id))
		.returning()
		.then((rows) => rows.at(0) ?? null),

	findManyOffset: async (opts: ScholarshipTrackingListOptions) => {
		const sortColumns = {
			createdAt: scholarshipTracking.createdAt,
			updatedAt: scholarshipTracking.updatedAt,
			batchNumber: scholarshipTracking.batchNumber,
			semester: scholarshipTracking.semester,
			academicYear: programOfferings.schoolYear,
			dateBilled: scholarshipTracking.dateBilled,
			datePayrolled: scholarshipTracking.datePayrolled,
			dateReleased: scholarshipTracking.dateReleased,
			dateLiquidated: scholarshipTracking.dateLiquidated,
			administrativeCost: scholarshipTracking.administrativeCost,
		};
		const order = opts.sortOrder === 'asc' ? asc : desc;
		const where = getConditions(opts);
		const [rows, totals] = await Promise.all([
			db.select(selection)
				.from(scholarshipTracking)
				.innerJoin(programOfferings, eq(scholarshipTracking.offeringId, programOfferings.id))
				.leftJoin(scholarshipPrograms, eq(programOfferings.scholarshipProgramId, scholarshipPrograms.id))
				.where(where)
				.orderBy(order(sortColumns[opts.sortField ?? 'createdAt']), order(scholarshipTracking.id))
				.limit(opts.perPage)
				.offset((opts.page - 1) * opts.perPage),
			db.select({ total: count() })
				.from(scholarshipTracking)
				.innerJoin(programOfferings, eq(scholarshipTracking.offeringId, programOfferings.id))
				.leftJoin(scholarshipPrograms, eq(programOfferings.scholarshipProgramId, scholarshipPrograms.id))
				.where(where),
		]);
		return { rows, total: Number(totals[0]?.total ?? 0) };
	},

	summary: async (filters: ScholarshipTrackingFilters) => {
		const [result] = await db.select({
			total: count(),
			billed: sql<number>`count(*) filter (where ${scholarshipTracking.billingStatus})`.mapWith(Number),
			payrolled: sql<number>`count(*) filter (where ${scholarshipTracking.payrollStatus})`.mapWith(Number),
			released: sql<number>`count(*) filter (where ${scholarshipTracking.stipendReleaseStatus})`.mapWith(Number),
			liquidated: sql<number>`count(*) filter (where ${scholarshipTracking.liquidationStatus})`.mapWith(Number),
			prArrived: sql<number>`count(*) filter (where ${scholarshipTracking.prArrived})`.mapWith(Number),
			administrativeCost: sql<string>`coalesce(sum(${scholarshipTracking.administrativeCost}), 0)::numeric(20, 2)::text`,
		})
			.from(scholarshipTracking)
			.innerJoin(programOfferings, eq(scholarshipTracking.offeringId, programOfferings.id))
			.leftJoin(scholarshipPrograms, eq(programOfferings.scholarshipProgramId, scholarshipPrograms.id))
			.where(getConditions(filters));
		return result;
	},
});

export type ScholarshipTrackingRepo = ReturnType<typeof createScholarshipTrackingRepo>;
