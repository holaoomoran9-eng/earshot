CREATE TABLE "beacon_tokens" (
	"token" text PRIMARY KEY NOT NULL,
	"device_id" uuid NOT NULL,
	"valid_from" timestamp with time zone NOT NULL,
	"valid_to" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "blocks" (
	"blocker_device_id" uuid NOT NULL,
	"blocked_device_id" uuid NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "blocks_blocker_device_id_blocked_device_id_pk" PRIMARY KEY("blocker_device_id","blocked_device_id")
);
--> statement-breakpoint
CREATE TABLE "catalog_tracks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"norm_key" text NOT NULL,
	"status" text NOT NULL,
	"title" text,
	"artist" text,
	"album" text,
	"recording_id" text,
	"release_id" text,
	"artwork_url" text,
	"checked_at" timestamp with time zone NOT NULL,
	CONSTRAINT "catalog_tracks_norm_key_unique" UNIQUE("norm_key")
);
--> statement-breakpoint
CREATE TABLE "dedupe_keys" (
	"key" "bytea" PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"secret_hash" "bytea" NOT NULL,
	"platform" text NOT NULL,
	"app_version" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	CONSTRAINT "devices_secret_hash_unique" UNIQUE("secret_hash")
);
--> statement-breakpoint
CREATE TABLE "plays" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"device_id" uuid NOT NULL,
	"raw_title" text NOT NULL,
	"raw_artist" text NOT NULL,
	"raw_album" text,
	"duration_ms" integer,
	"norm_key" text NOT NULL,
	"catalog_track_id" uuid,
	"match_status" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"refreshed_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "reach_daily" (
	"device_id" uuid NOT NULL,
	"day" date NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "reach_daily_device_id_day_pk" PRIMARY KEY("device_id","day")
);
--> statement-breakpoint
CREATE TABLE "reactions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"target_device_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"track_title" text NOT NULL,
	"track_artist" text NOT NULL,
	"ref_hash" "bytea" NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "reactions_ref_hash_unique" UNIQUE("ref_hash")
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter_device_id" uuid,
	"reported_device_id" uuid,
	"track_title" text NOT NULL,
	"track_artist" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "beacon_tokens" ADD CONSTRAINT "beacon_tokens_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocker_device_id_devices_id_fk" FOREIGN KEY ("blocker_device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocked_device_id_devices_id_fk" FOREIGN KEY ("blocked_device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plays" ADD CONSTRAINT "plays_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plays" ADD CONSTRAINT "plays_catalog_track_id_catalog_tracks_id_fk" FOREIGN KEY ("catalog_track_id") REFERENCES "public"."catalog_tracks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reach_daily" ADD CONSTRAINT "reach_daily_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reactions" ADD CONSTRAINT "reactions_target_device_id_devices_id_fk" FOREIGN KEY ("target_device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_device_id_devices_id_fk" FOREIGN KEY ("reporter_device_id") REFERENCES "public"."devices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reported_device_id_devices_id_fk" FOREIGN KEY ("reported_device_id") REFERENCES "public"."devices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "beacon_tokens_device_slot" ON "beacon_tokens" USING btree ("device_id","valid_from");--> statement-breakpoint
CREATE INDEX "beacon_tokens_valid_to" ON "beacon_tokens" USING btree ("valid_to");--> statement-breakpoint
CREATE INDEX "blocks_blocked" ON "blocks" USING btree ("blocked_device_id");--> statement-breakpoint
CREATE INDEX "dedupe_keys_expires" ON "dedupe_keys" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "plays_device_started" ON "plays" USING btree ("device_id","started_at");--> statement-breakpoint
CREATE INDEX "reactions_target_id" ON "reactions" USING btree ("target_device_id","id");