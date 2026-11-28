CREATE TYPE "public"."application_form_program_type" AS ENUM('tes', 'tdp');--> statement-breakpoint
CREATE TABLE "application_form_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"offering_id" uuid NOT NULL,
	"program_type" "application_form_program_type" NOT NULL,
	"version" integer NOT NULL,
	"memo_reference" text,
	"definition" jsonb NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_form_versions_positive_version" CHECK ("application_form_versions"."version" > 0),
	CONSTRAINT "application_form_versions_definition_program_type" CHECK ("application_form_versions"."definition"->>'programType' = "application_form_versions"."program_type"::text)
);
--> statement-breakpoint
ALTER TABLE "addresses" ALTER COLUMN "barangay" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "gwa" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "citizenship" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "birthplace" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "number_of_siblings" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "school_sector" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "school_name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "school_address" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "parents" ALTER COLUMN "vital_status" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "parents" ALTER COLUMN "occupation" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "parents" ALTER COLUMN "monthly_income" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "form_version_id" uuid;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "answers" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "application_form_versions" ADD CONSTRAINT "application_form_versions_offering_id_program_offerings_id_fk" FOREIGN KEY ("offering_id") REFERENCES "public"."program_offerings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "application_form_versions_offering_version_unique" ON "application_form_versions" USING btree ("offering_id","version");--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_form_version_id_application_form_versions_id_fk" FOREIGN KEY ("form_version_id") REFERENCES "public"."application_form_versions"("id") ON DELETE no action ON UPDATE no action;