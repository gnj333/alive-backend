CREATE TABLE "safe_walk_observers" (
	"session_id" uuid NOT NULL,
	"user_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "safe_walk_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "safe_walk_observers" ADD CONSTRAINT "safe_walk_observers_session_id_safe_walk_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."safe_walk_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "safe_walk_observers" ADD CONSTRAINT "safe_walk_observers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "safe_walk_sessions" ADD CONSTRAINT "safe_walk_sessions_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "safe_walk_observers_pair_unique" ON "safe_walk_observers" USING btree ("session_id","user_id");--> statement-breakpoint
CREATE INDEX "safe_walk_observers_user_idx" ON "safe_walk_observers" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "safe_walk_one_active_per_owner" ON "safe_walk_sessions" USING btree ("owner_id") WHERE "safe_walk_sessions"."finished_at" is null;--> statement-breakpoint
CREATE INDEX "safe_walk_owner_started_idx" ON "safe_walk_sessions" USING btree ("owner_id","started_at");