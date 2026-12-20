CREATE TABLE IF NOT EXISTS "practice_attempts" (
	"id" text PRIMARY KEY NOT NULL,
	"candidate_id" text NOT NULL,
	"module_id" text NOT NULL,
	"task" text NOT NULL,
	"answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"wrong" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"right_count" integer NOT NULL,
	"total" integer NOT NULL,
	"passed" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "module_progress" ADD COLUMN IF NOT EXISTS "practice_passed_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "modules" ADD COLUMN IF NOT EXISTS "practice_task" text;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "practice_attempts" ADD CONSTRAINT "practice_attempts_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "practice_attempts" ADD CONSTRAINT "practice_attempts_module_id_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."modules"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "practice_attempts_candidate_idx" ON "practice_attempts" USING btree ("candidate_id","module_id");
