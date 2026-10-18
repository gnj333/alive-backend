CREATE TABLE "status_comments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"status_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "status_comments_text_length_check" CHECK (char_length(btrim("status_comments"."text")) between 1 and 1000)
);
--> statement-breakpoint
ALTER TABLE "status_comments" ADD CONSTRAINT "status_comments_status_id_statuses_id_fk" FOREIGN KEY ("status_id") REFERENCES "public"."statuses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status_comments" ADD CONSTRAINT "status_comments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "status_comments_status_created_at_idx" ON "status_comments" USING btree ("status_id","created_at");--> statement-breakpoint
CREATE INDEX "status_comments_user_id_idx" ON "status_comments" USING btree ("user_id");