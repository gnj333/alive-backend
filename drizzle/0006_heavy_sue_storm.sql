CREATE TYPE "public"."status_activity_type" AS ENUM('HOME', 'WORK', 'DRIVING', 'WALKING', 'SLEEPING', 'BUSY', 'FREE', 'CUSTOM');--> statement-breakpoint
CREATE TABLE "status_media" (
	"id" uuid PRIMARY KEY NOT NULL,
	"status_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"size" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "status_media_size_check" CHECK ("status_media"."size" between 1 and 5242880)
);
--> statement-breakpoint
CREATE TABLE "status_visibility" (
	"id" uuid PRIMARY KEY NOT NULL,
	"status_id" uuid NOT NULL,
	"group_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "statuses" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"text" text,
	"emoji" text,
	"mood" text,
	"activity_type" "status_activity_type",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "status_media" ADD CONSTRAINT "status_media_status_id_statuses_id_fk" FOREIGN KEY ("status_id") REFERENCES "public"."statuses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status_visibility" ADD CONSTRAINT "status_visibility_status_id_statuses_id_fk" FOREIGN KEY ("status_id") REFERENCES "public"."statuses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status_visibility" ADD CONSTRAINT "status_visibility_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statuses" ADD CONSTRAINT "statuses_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "status_media_status_id_unique" ON "status_media" USING btree ("status_id");--> statement-breakpoint
CREATE UNIQUE INDEX "status_visibility_status_group_unique" ON "status_visibility" USING btree ("status_id","group_id");--> statement-breakpoint
CREATE INDEX "status_visibility_status_id_idx" ON "status_visibility" USING btree ("status_id");--> statement-breakpoint
CREATE INDEX "status_visibility_group_id_idx" ON "status_visibility" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "statuses_owner_created_at_idx" ON "statuses" USING btree ("owner_id","created_at");