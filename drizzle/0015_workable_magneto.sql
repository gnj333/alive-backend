CREATE TYPE "public"."sos_state" AS ENUM('active', 'resolved', 'cancelled');--> statement-breakpoint
CREATE TABLE "sos_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"recipient_ids" uuid[] NOT NULL,
	"state" "sos_state" DEFAULT 'active' NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"accuracy" double precision,
	"location_updated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "sos_events_latitude_check" CHECK ("sos_events"."latitude" is null or "sos_events"."latitude" between -90 and 90),
	CONSTRAINT "sos_events_longitude_check" CHECK ("sos_events"."longitude" is null or "sos_events"."longitude" between -180 and 180)
);
--> statement-breakpoint
ALTER TABLE "sos_events" ADD CONSTRAINT "sos_events_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sos_events_owner_created_idx" ON "sos_events" USING btree ("owner_id","created_at");--> statement-breakpoint
CREATE INDEX "sos_events_recipient_ids_idx" ON "sos_events" USING gin ("recipient_ids");