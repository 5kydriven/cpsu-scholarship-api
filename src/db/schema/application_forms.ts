import { sql } from 'drizzle-orm';
import { check, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import type { FormDefinition } from '@/lib/application-forms';
import { programOfferings } from './program_offerings';

export const applicationFormProgramTypeEnum = pgEnum('application_form_program_type', ['tes', 'tdp']);

export const applicationFormVersions = pgTable(
	'application_form_versions',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		offeringId: uuid('offering_id').notNull().references(() => programOfferings.id),
		programType: applicationFormProgramTypeEnum('program_type').notNull(),
		version: integer('version').notNull(),
		memoReference: text('memo_reference'),
		definition: jsonb('definition').$type<FormDefinition>().notNull(),
		publishedAt: timestamp('published_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
		createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	},
	(table) => [
		uniqueIndex('application_form_versions_offering_version_unique').on(table.offeringId, table.version),
		check('application_form_versions_positive_version', sql`${table.version} > 0`),
		check('application_form_versions_definition_program_type', sql`${table.definition}->>'programType' = ${table.programType}::text`),
	],
);

export type ApplicationFormVersion = typeof applicationFormVersions.$inferSelect;
export type NewApplicationFormVersion = typeof applicationFormVersions.$inferInsert;
