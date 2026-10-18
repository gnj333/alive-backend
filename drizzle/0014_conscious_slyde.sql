CREATE TYPE "public"."location_sharing_mode" AS ENUM('off', 'foreground', 'always');--> statement-breakpoint
CREATE TABLE "location_sharing" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"mode" "location_sharing_mode" DEFAULT 'off' NOT NULL,
	"revision" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "location_sharing" ADD CONSTRAINT "location_sharing_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
INSERT INTO "location_sharing" ("user_id", "mode", "revision")
SELECT "user_id", 'foreground', gen_random_uuid() FROM "user_locations";
