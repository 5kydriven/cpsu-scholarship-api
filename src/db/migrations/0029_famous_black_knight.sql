CREATE TABLE "scholarship_tracking" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"offering_id" uuid NOT NULL,
	"batch_number" text NOT NULL,
	"type" text,
	"semester" integer NOT NULL,
	"billing_status" boolean DEFAULT false NOT NULL,
	"date_billed" date,
	"payroll_status" boolean DEFAULT false NOT NULL,
	"date_payrolled" date,
	"stipend_release_status" boolean DEFAULT false NOT NULL,
	"date_released" date,
	"administrative_cost" numeric(12, 2),
	"pr_date" date,
	"pr_arrived" boolean DEFAULT false NOT NULL,
	"liquidation_status" boolean DEFAULT false NOT NULL,
	"date_liquidated" date,
	"is_archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text NOT NULL,
	"updated_by" text NOT NULL,
	CONSTRAINT "scholarship_tracking_batch_check" CHECK (length(trim("scholarship_tracking"."batch_number")) BETWEEN 1 AND 100 AND "scholarship_tracking"."batch_number" = trim("scholarship_tracking"."batch_number")),
	CONSTRAINT "scholarship_tracking_type_check" CHECK ("scholarship_tracking"."type" IN ('New', 'Continuing')),
	CONSTRAINT "scholarship_tracking_semester_check" CHECK ("scholarship_tracking"."semester" IN (1, 2)),
	CONSTRAINT "scholarship_tracking_cost_check" CHECK ("scholarship_tracking"."administrative_cost" >= 0),
	CONSTRAINT "scholarship_tracking_billing_date_check" CHECK ("scholarship_tracking"."billing_status" = ("scholarship_tracking"."date_billed" IS NOT NULL)),
	CONSTRAINT "scholarship_tracking_payroll_date_check" CHECK ("scholarship_tracking"."payroll_status" = ("scholarship_tracking"."date_payrolled" IS NOT NULL)),
	CONSTRAINT "scholarship_tracking_release_date_check" CHECK ("scholarship_tracking"."stipend_release_status" = ("scholarship_tracking"."date_released" IS NOT NULL)),
	CONSTRAINT "scholarship_tracking_liquidation_date_check" CHECK ("scholarship_tracking"."liquidation_status" = ("scholarship_tracking"."date_liquidated" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "scholarship_tracking" ADD CONSTRAINT "scholarship_tracking_offering_id_program_offerings_id_fk" FOREIGN KEY ("offering_id") REFERENCES "public"."program_offerings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scholarship_tracking" ADD CONSTRAINT "scholarship_tracking_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scholarship_tracking" ADD CONSTRAINT "scholarship_tracking_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_scholarship_tracking_offering" ON "scholarship_tracking" USING btree ("offering_id");--> statement-breakpoint
CREATE UNIQUE INDEX "scholarship_tracking_batch_unique" ON "scholarship_tracking" USING btree ("offering_id",lower("batch_number"),"semester",coalesce("type", ''));