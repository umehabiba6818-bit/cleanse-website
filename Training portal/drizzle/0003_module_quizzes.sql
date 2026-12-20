CREATE TABLE IF NOT EXISTS "module_quiz_attempts" (
	"id" text PRIMARY KEY NOT NULL,
	"candidate_id" text NOT NULL,
	"module_id" text NOT NULL,
	"items" jsonb NOT NULL,
	"answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'in_progress' NOT NULL,
	"correct_count" integer,
	"total" integer NOT NULL,
	"pass_mark" integer NOT NULL,
	"score" integer,
	"passed" boolean,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "video_at_sec" integer;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "module_quiz_attempts" ADD CONSTRAINT "module_quiz_attempts_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "module_quiz_attempts" ADD CONSTRAINT "module_quiz_attempts_module_id_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."modules"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "module_quiz_attempts_candidate_idx" ON "module_quiz_attempts" USING btree ("candidate_id","module_id");
