-- 0016: password recovery flow.
-- - customers.session_version: bumped on password reset to revoke existing sessions.
-- - password_reset_tokens: SHA-256 hashes of single-use, short-lived reset tokens.
-- - rate_limits: fixed-window counters for the forgot/reset endpoints.
--
-- NOT YET REGISTERED in drizzle/meta/_journal.json and NOT YET APPLIED (same convention as 0012–0015).
-- Apply manually to the target database before deploying the code that uses it.

ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "session_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "customer_id" uuid NOT NULL,
  "token_hash" text NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "used_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "password_reset_tokens_token_hash_unique" UNIQUE ("token_hash")
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "password_reset_tokens"
    ADD CONSTRAINT "password_reset_tokens_customer_id_customers_id_fk"
    FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "password_reset_tokens_customer_id_idx" ON "password_reset_tokens" ("customer_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "rate_limits" (
  "key" text PRIMARY KEY NOT NULL,
  "hits" integer NOT NULL,
  "window_start" timestamp with time zone NOT NULL
);
