import { relations, sql } from 'drizzle-orm';
import {
	index,
	jsonb,
	pgEnum,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from 'drizzle-orm/pg-core';
import { addresses } from './addresses';
import { courses } from './course';
import { parents } from './parents';
import { payouts } from './payouts';
import { programOfferings } from './program_offerings';
import { student } from './student';
import { user } from './auth';
import { applicationFormVersions } from './application_forms';
import type { FormAnswers } from '@/lib/application-forms';

export const applicationStatusEnum = pgEnum('application_status', [
	'pending',
	'under_review',
	'approved',
	'rejected',
]);

export const applications = pgTable(
	'applications',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		studentId: uuid('student_id')
			.notNull()
			.references(() => student.id, { onDelete: 'cascade' }),
		offeringId: uuid('offering_id')
			.notNull()
			.references(() => programOfferings.id),
		courseId: uuid('course_id').references(() => courses.id),
		formVersionId: uuid('form_version_id').references(() => applicationFormVersions.id),
		answers: jsonb('answers').$type<FormAnswers>().notNull().default({}),
		firstName: text('first_name').notNull(),
		lastName: text('last_name').notNull(),
		middleName: text('middle_name'),
		extName: text('ext_name'),
		gender: text('gender').notNull(),
		birthdate: text('birthdate').notNull(),
		yearLevel: text('year_level').notNull(),
		gwa: text('gwa'),
		citizenship: text('citizenship'),
		birthplace: text('birthplace'),
		email: text('email').notNull(),
		numberOfSiblings: text('number_of_siblings'),
		contactNumber: text('contact_number').notNull(),
		schoolSector: text('school_sector'),
		schoolName: text('school_name'),
		schoolAddress: text('school_address'),
		otherFinancialAssistance: text('other_financial_assistance'),
		pwdUrl: text('pwd_url'),
		ipUrl: text('ip_url'),
		fourPsUrl: text('fourps_url'),
		documentUrl: text('document_url').array(),
		status: applicationStatusEnum('status').default('pending').notNull(),
		reviewedBy: text('reviewed_by').references(() => user.id),
		reviewedAt: timestamp('reviewed_at', {
			withTimezone: true,
			mode: 'string',
		}),
		yearLevelAtApproval: text('year_level_at_approval'),
		expectedGraduationSy: text('expected_graduation_sy'),
		maxPayoutSy: text('max_payout_sy'),
		createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
			.defaultNow()
			.notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
			.defaultNow()
			.notNull(),
	},
	(table) => [
		uniqueIndex('applications_student_id_offering_id_unique').on(
			table.studentId,
			table.offeringId,
		),
		uniqueIndex('one_approved_per_student')
			.on(table.studentId)
			.where(sql`${table.status} = 'approved'`),
		index('idx_applications_offering_id').on(table.offeringId),
		index('idx_applications_course_id').on(table.courseId),
		index('idx_applications_status').on(table.status),
		index('idx_applications_status_offering_id').on(
			table.status,
			table.offeringId,
		),
		index('idx_applications_status_course_id').on(
			table.status,
			table.courseId,
		),
		index('idx_applications_offering_created_at').on(
			table.offeringId,
			table.createdAt,
		),
		index('idx_applications_status_reviewed_at').on(
			table.status,
			table.reviewedAt,
		),
	],
);

export const applicationsRelations = relations(
	applications,
	({ many, one }) => ({
		addresses: many(addresses),
		parents: many(parents),
		payouts: many(payouts),
		offering: one(programOfferings, {
			fields: [applications.offeringId],
			references: [programOfferings.id],
		}),
		student: one(student, {
			fields: [applications.studentId],
			references: [student.id],
		}),
		course: one(courses, {
			fields: [applications.courseId],
			references: [courses.id],
		}),
		reviewer: one(user, {
			fields: [applications.reviewedBy],
			references: [user.id],
		}),
	}),
);

export type Application = typeof applications.$inferSelect;
export type NewApplication = typeof applications.$inferInsert;
