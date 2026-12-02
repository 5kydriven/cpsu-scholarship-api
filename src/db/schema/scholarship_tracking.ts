import { sql } from 'drizzle-orm';
import {
	boolean,
	check,
	date,
	index,
	integer,
	numeric,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { programOfferings } from './program_offerings';

export const scholarshipTracking = pgTable(
	'scholarship_tracking',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		offeringId: uuid('offering_id')
			.notNull()
			.references(() => programOfferings.id, { onDelete: 'restrict' }),
		batchNumber: text('batch_number').notNull(),
		type: text('type', { enum: ['New', 'Continuing'] }),
		semester: integer('semester').notNull(),
		billingStatus: boolean('billing_status').notNull().default(false),
		dateBilled: date('date_billed', { mode: 'string' }),
		payrollStatus: boolean('payroll_status').notNull().default(false),
		datePayrolled: date('date_payrolled', { mode: 'string' }),
		stipendReleaseStatus: boolean('stipend_release_status')
			.notNull()
			.default(false),
		dateReleased: date('date_released', { mode: 'string' }),
		administrativeCost: numeric('administrative_cost', { precision: 12, scale: 2 }),
		prDate: date('pr_date', { mode: 'string' }),
		prArrived: boolean('pr_arrived').notNull().default(false),
		liquidationStatus: boolean('liquidation_status').notNull().default(false),
		dateLiquidated: date('date_liquidated', { mode: 'string' }),
		isArchived: boolean('is_archived').notNull().default(false),
		createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
			.defaultNow()
			.notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
			.defaultNow()
			.notNull(),
		createdBy: text('created_by')
			.notNull()
			.references(() => user.id, { onDelete: 'restrict' }),
		updatedBy: text('updated_by')
			.notNull()
			.references(() => user.id, { onDelete: 'restrict' }),
	},
	(table) => [
		index('idx_scholarship_tracking_offering').on(table.offeringId),
		uniqueIndex('scholarship_tracking_batch_unique').on(
			table.offeringId,
			sql`lower(${table.batchNumber})`,
			table.semester,
			sql`coalesce(${table.type}, '')`,
		),
		check(
			'scholarship_tracking_batch_check',
			sql`length(trim(${table.batchNumber})) BETWEEN 1 AND 100 AND ${table.batchNumber} = trim(${table.batchNumber})`,
		),
		check(
			'scholarship_tracking_type_check',
			sql`${table.type} IN ('New', 'Continuing')`,
		),
		check(
			'scholarship_tracking_semester_check',
			sql`${table.semester} IN (1, 2)`,
		),
		check(
			'scholarship_tracking_cost_check',
			sql`${table.administrativeCost} >= 0`,
		),
		check(
			'scholarship_tracking_billing_date_check',
			sql`${table.billingStatus} = (${table.dateBilled} IS NOT NULL)`,
		),
		check(
			'scholarship_tracking_payroll_date_check',
			sql`${table.payrollStatus} = (${table.datePayrolled} IS NOT NULL)`,
		),
		check(
			'scholarship_tracking_release_date_check',
			sql`${table.stipendReleaseStatus} = (${table.dateReleased} IS NOT NULL)`,
		),
		check(
			'scholarship_tracking_liquidation_date_check',
			sql`${table.liquidationStatus} = (${table.dateLiquidated} IS NOT NULL)`,
		),
	],
);

export type ScholarshipTracking = typeof scholarshipTracking.$inferSelect;
export type NewScholarshipTracking = typeof scholarshipTracking.$inferInsert;
