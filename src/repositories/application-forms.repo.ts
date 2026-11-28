import { desc, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { applicationFormVersions, type NewApplicationFormVersion } from '@/db/schema/application_forms';
import { programOfferings } from '@/db/schema/program_offerings';

export const createApplicationFormsRepo = (db: Db) => ({
	findById: (id: string) => db.select().from(applicationFormVersions)
		.where(eq(applicationFormVersions.id, id)).limit(1).then((rows) => rows[0] ?? null),

	findOffering: (id: string) => db.select().from(programOfferings)
		.where(eq(programOfferings.id, id)).limit(1).then((rows) => rows[0] ?? null),

	listByOffering: (offeringId: string) => db.select().from(applicationFormVersions)
		.where(eq(applicationFormVersions.offeringId, offeringId))
		.orderBy(desc(applicationFormVersions.version)),

	create: (data: NewApplicationFormVersion) => db.transaction(async (tx) => {
		// Serialize publications for one offering, including its first program type.
		const [offering] = await tx.select().from(programOfferings)
			.where(eq(programOfferings.id, data.offeringId)).for('update');
		if (!offering) return { type: 'missing' } as const;
		if (offering.isArchived) return { type: 'archived' } as const;

		const [existing] = await tx.select({ programType: applicationFormVersions.programType })
			.from(applicationFormVersions)
			.where(eq(applicationFormVersions.offeringId, data.offeringId)).limit(1);
		if (existing && existing.programType !== data.programType) {
			return { type: 'program_type_conflict' } as const;
		}

		const [form] = await tx.insert(applicationFormVersions).values(data).returning();
		return { type: 'created', form } as const;
	}),
});

export type ApplicationFormsRepo = ReturnType<typeof createApplicationFormsRepo>;
