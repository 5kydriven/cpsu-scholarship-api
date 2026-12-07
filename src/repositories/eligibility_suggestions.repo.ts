import type { Db } from '@/db';
import {
	applications,
	eligibilitySuggestionRuns,
	eligibilitySuggestions,
	programOfferings,
	type NewEligibilitySuggestion,
	type NewEligibilitySuggestionRun,
} from '@/db/schema';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';

const suggestionApplicationWithRelations = {
	addresses: true,
	parents: true,
	offering: true,
	student: true,
	course: true,
} as const;

export const createEligibilitySuggestionsRepo = (db: Db) => ({
	findRunByOfferingId: (offeringId: string) =>
		db.query.eligibilitySuggestionRuns
			.findFirst({
				where: eq(eligibilitySuggestionRuns.offeringId, offeringId),
				with: {
					generatedByUser: true,
				},
			})
			.then((r) => r ?? null),

	findRunsByOfferingId: (offeringId: string) =>
		db.query.eligibilitySuggestionRuns.findMany({
			where: eq(eligibilitySuggestionRuns.offeringId, offeringId),
			orderBy: desc(eligibilitySuggestionRuns.generatedAt),
			with: {
				generatedByUser: true,
			},
		}),

	findRunDetail: (offeringId: string, runId: string) =>
		db.query.eligibilitySuggestionRuns
			.findFirst({
				where: and(
					eq(eligibilitySuggestionRuns.id, runId),
					eq(eligibilitySuggestionRuns.offeringId, offeringId),
				),
				with: {
					generatedByUser: true,
					suggestions: {
						orderBy: asc(eligibilitySuggestions.rank),
						with: {
							application: {
								with: suggestionApplicationWithRelations,
							},
						},
					},
				},
			})
			.then((r) => r ?? null),

	createRunWithSuggestionsAndMarkApplications: async (
		runData: NewEligibilitySuggestionRun,
		suggestionsData: Omit<NewEligibilitySuggestion, 'runId'>[],
		applicationIds: string[],
		reviewedAt: string,
		expectedApplications: { id: string; status: string; updatedAt: string }[],
		replaceRun?: { id: string; updatedAt: string },
	) =>
		db.transaction(async (tx) => {
			// Match approval's lock order so recovery cannot overwrite a final decision.
			const [offering] = await tx.select().from(programOfferings)
				.where(eq(programOfferings.id, runData.offeringId)).for('update');
			if (!offering) return { type: 'offering_missing' as const };
			if (offering.isActive) return { type: 'offering_active' as const };

			if (replaceRun) {
				const [existingRun] = await tx.select().from(eligibilitySuggestionRuns)
					.where(and(eq(eligibilitySuggestionRuns.id, replaceRun.id),
						eq(eligibilitySuggestionRuns.offeringId, runData.offeringId))).for('update');
				if (!existingRun || Date.parse(existingRun.updatedAt) !== Date.parse(replaceRun.updatedAt)) {
					return { type: 'changed' as const };
				}
			}

			if (applicationIds.length > 0) {
				const lockedApplications = await tx.select().from(applications)
					.where(inArray(applications.id, applicationIds))
					.orderBy(asc(applications.id)).for('update');
				const expectedById = new Map(expectedApplications.map((application) => [application.id, application]));
				if (lockedApplications.length !== applicationIds.length || lockedApplications.some((application) => {
					const expected = expectedById.get(application.id);
					return !expected || application.offeringId !== runData.offeringId
						|| !['pending', 'under_review'].includes(application.status)
						|| application.status !== expected.status
						|| Date.parse(application.updatedAt) !== Date.parse(expected.updatedAt);
				})) return { type: 'changed' as const };
			}

			const run = replaceRun
				? await tx.update(eligibilitySuggestionRuns)
					.set({ ...runData, updatedAt: reviewedAt })
					.where(eq(eligibilitySuggestionRuns.id, replaceRun.id)).returning().then((r) => r[0])
				: await tx.insert(eligibilitySuggestionRuns).values(runData).returning().then((r) => r[0]);

			if (replaceRun) {
				await tx.delete(eligibilitySuggestions).where(eq(eligibilitySuggestions.runId, run.id));
			}

			if (suggestionsData.length > 0) {
				await tx.insert(eligibilitySuggestions).values(
					suggestionsData.map((suggestion) => ({
						...suggestion,
						runId: run.id,
					})),
				);
			}

			if (applicationIds.length > 0) {
				await tx
					.update(applications)
					.set({
						status: 'under_review',
						updatedAt: reviewedAt,
					})
					.where(and(inArray(applications.id, applicationIds), eq(applications.status, 'pending')));
			}

			const updatedApplications =
				applicationIds.length === 0
					? []
					: await tx.query.applications.findMany({
							where: inArray(applications.id, applicationIds),
							with: suggestionApplicationWithRelations,
						});

			return { type: 'saved' as const, run, updatedApplications };
		}),
});

export type EligibilitySuggestionsRepo = ReturnType<
	typeof createEligibilitySuggestionsRepo
>;

export type EligibilitySuggestionRunDetail = NonNullable<
	Awaited<ReturnType<EligibilitySuggestionsRepo['findRunDetail']>>
>;
