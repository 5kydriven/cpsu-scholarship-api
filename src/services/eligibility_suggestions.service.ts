import type { EligibilityCriteriaSnapshot } from '@/db/schema';
import { Errors } from '@/lib/errors';
import { hasMeaningfulPriorityValue } from '@/lib/application-priority-values';
import type { ApplicationsRepo } from '@/repositories/applications';
import type {
	EligibilitySuggestionRunDetail,
	EligibilitySuggestionsRepo,
} from '@/repositories/eligibility_suggestions.repo';
import type { ProgramOfferingsRepo } from '@/repositories/program_offerings.repo';
import {
	orderApplicationsByIds,
	toApplicationResponse,
	type ApplicationRecord,
} from '@/utils/application-helpers';

const criteriaSnapshot: EligibilityCriteriaSnapshot = {
	minimumPriorityCount: 1,
	priorityProofs: ['fourPs', 'ip', 'pwd'],
	rankingOrder: [
		'priorityCount desc',
		'createdAt asc',
		'id asc',
	],
};

type EligibleApplication = {
	application: ApplicationRecord;
	priorityProofs: string[];
};

type GeneratedByUser = {
	id: string;
	name: string;
	email: string;
	role: string;
};

export const createEligibilitySuggestionsService = (
	programOfferingsRepo: ProgramOfferingsRepo,
	applicationsRepo: ApplicationsRepo,
	eligibilitySuggestionsRepo: EligibilitySuggestionsRepo,
) => ({
	async generate(offeringId: string, generatedByUser: GeneratedByUser) {
		const offering = await programOfferingsRepo.findById(offeringId);
		if (!offering) throw Errors.notFound('Program Offering not found');

		if (offering.isActive) {
			throw Errors.conflict(
				'Eligibility suggestions can only be generated for inactive offerings',
			);
		}

		const existingRun =
			await eligibilitySuggestionsRepo.findRunByOfferingId(offeringId);
		if (existingRun) {
			throw Errors.conflict(
				'Eligibility suggestions already generated for this offering',
			);
		}

		const pendingApplications =
			await applicationsRepo.findPendingByOfferingId(offeringId);
		const rankedApplications = pendingApplications
			.map(toEligibleApplication)
			.filter((application): application is EligibleApplication => application !== null)
			.sort(compareEligibleApplications);

		const generatedAt = new Date().toISOString();
		const suggestionPayloads = rankedApplications.map((application, index) => ({
			applicationId: application.application.id,
			rank: index + 1,
			gwa: null,
			annualFamilyIncome: null,
			priorityProofs: application.priorityProofs,
		}));

		const { run, updatedApplications } = await eligibilitySuggestionsRepo
			.createRunWithSuggestionsAndMarkApplications(
				{
					offeringId,
					generatedBy: generatedByUser.id,
					generatedAt,
					criteriaSnapshot,
					suggestedCount: rankedApplications.length,
				},
				suggestionPayloads,
				rankedApplications.map(({ application }) => application.id),
				generatedAt,
			)
			.catch((error) => {
				throw toCreateRunError(error);
			});
		const orderedApplications = orderApplicationsByIds(
			updatedApplications,
			rankedApplications.map(({ application }) => application.id),
		);

		return {
			run: toRunResponse(run),
			generatedByUser,
			suggestions: rankedApplications.map((application, index) => ({
				rank: index + 1,
				application: toApplicationResponse(
					orderedApplications[index] ?? application.application,
				),
				gwa: null,
				annualFamilyIncome: null,
				priorityCount: application.priorityProofs.length,
				priorityProofs: application.priorityProofs,
			})),
		};
	},

	async listRuns(offeringId: string) {
		const offering = await programOfferingsRepo.findById(offeringId);
		if (!offering) throw Errors.notFound('Program Offering not found');

		const runs = await eligibilitySuggestionsRepo.findRunsByOfferingId(
			offeringId,
		);

		return {
			data: runs.map((run) => ({
				run: toRunResponse(run),
				generatedByUser: toGeneratedByUserResponse(run.generatedByUser),
			})),
		};
	},

	async getRun(offeringId: string, runId: string) {
		const offering = await programOfferingsRepo.findById(offeringId);
		if (!offering) throw Errors.notFound('Program Offering not found');

		const run = await eligibilitySuggestionsRepo.findRunDetail(
			offeringId,
			runId,
		);
		if (!run) throw Errors.notFound('Eligibility suggestion run not found');

		return toRunDetailResponse(run);
	},
});

const toEligibleApplication = (
	application: ApplicationRecord,
): EligibleApplication | null => {
	const priorityProofs = getPriorityProofs(application);
	if (priorityProofs.length === 0) return null;

	return {
		application,
		priorityProofs,
	};
};

const compareEligibleApplications = (
	left: EligibleApplication,
	right: EligibleApplication,
) => {
	return (
		right.priorityProofs.length - left.priorityProofs.length ||
		Date.parse(left.application.createdAt) - Date.parse(right.application.createdAt) ||
		left.application.id.localeCompare(right.application.id)
	);
};

const getPriorityProofs = (
	application: Pick<ApplicationRecord, 'answers'>,
) => {
	const answers = application.answers ?? {};
	return [
		hasMeaningfulPriorityValue(answers.fourPsId) ? 'fourPs' : null,
		hasMeaningfulPriorityValue(answers.ipId) || hasMeaningfulPriorityValue(answers.indigenousPeopleGroup) ? 'ip' : null,
		hasMeaningfulPriorityValue(answers.pwdId) ? 'pwd' : null,
	].filter((proof): proof is string => proof !== null);
};

const isUniqueConstraintError = (error: unknown) =>
	typeof error === 'object' &&
	error !== null &&
	'code' in error &&
	error.code === '23505';

const toCreateRunError = (error: unknown) => {
	if (isUniqueConstraintError(error)) {
		return Errors.conflict(
			'Eligibility suggestions already generated for this offering',
		);
	}

	return error;
};

const toRunResponse = (
	run: Pick<
		EligibilitySuggestionRunDetail,
		| 'id'
		| 'offeringId'
		| 'generatedBy'
		| 'generatedAt'
		| 'criteriaSnapshot'
		| 'suggestedCount'
	>,
) => ({
	id: run.id,
	offeringId: run.offeringId,
	generatedBy: run.generatedBy,
	generatedAt: run.generatedAt,
	criteriaSnapshot: run.criteriaSnapshot,
	suggestedCount: run.suggestedCount,
});

const toGeneratedByUserResponse = (
	user: EligibilitySuggestionRunDetail['generatedByUser'] | null,
) =>
	user
		? {
				id: user.id,
				name: user.name,
				email: user.email,
				role: user.role,
			}
		: null;

const toRunDetailResponse = (run: EligibilitySuggestionRunDetail) => ({
	run: toRunResponse(run),
	generatedByUser: toGeneratedByUserResponse(run.generatedByUser),
	suggestions: run.suggestions.map((suggestion) => ({
		rank: suggestion.rank,
		application: toApplicationResponse(suggestion.application),
		gwa: suggestion.gwa === null ? null : Number(suggestion.gwa),
		annualFamilyIncome: suggestion.annualFamilyIncome === null ? null : Number(suggestion.annualFamilyIncome),
		priorityCount: suggestion.priorityProofs.length,
		priorityProofs: suggestion.priorityProofs,
	})),
});

export type EligibilitySuggestionsService = ReturnType<
	typeof createEligibilitySuggestionsService
>;
