CREATE TYPE "public"."status_reaction_type" AS ENUM('HEART', 'LIKE', 'FIRE', 'LAUGH', 'SAD');--> statement-breakpoint
CREATE TABLE "status_reactions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"status_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "status_reaction_type" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "status_reactions" ADD CONSTRAINT "status_reactions_status_id_statuses_id_fk" FOREIGN KEY ("status_id") REFERENCES "public"."statuses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status_reactions" ADD CONSTRAINT "status_reactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "status_reactions_status_user_unique" ON "status_reactions" USING btree ("status_id","user_id");--> statement-breakpoint
CREATE INDEX "status_reactions_user_id_idx" ON "status_reactions" USING btree ("user_id");