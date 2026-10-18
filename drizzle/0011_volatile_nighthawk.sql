CREATE TABLE "user_heartbeats" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"last_active_at" timestamp with time zone,
	"last_location_at" timestamp with time zone,
	"battery_level" integer,
	CONSTRAINT "user_heartbeats_battery_level_check" CHECK ("user_heartbeats"."battery_level" is null or "user_heartbeats"."battery_level" between 0 and 100)
);
--> statement-breakpoint
ALTER TABLE "user_heartbeats" ADD CONSTRAINT "user_heartbeats_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;