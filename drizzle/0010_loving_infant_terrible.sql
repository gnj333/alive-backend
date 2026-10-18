CREATE TABLE "user_locations" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"accuracy" double precision,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_locations_latitude_check" CHECK ("user_locations"."latitude" between -90 and 90),
	CONSTRAINT "user_locations_longitude_check" CHECK ("user_locations"."longitude" between -180 and 180),
	CONSTRAINT "user_locations_accuracy_check" CHECK ("user_locations"."accuracy" is null or "user_locations"."accuracy" >= 0)
);
--> statement-breakpoint
ALTER TABLE "user_locations" ADD CONSTRAINT "user_locations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;