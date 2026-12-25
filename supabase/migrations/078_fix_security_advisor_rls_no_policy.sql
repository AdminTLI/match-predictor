-- Fix Security Advisor: rls_enabled_no_policy on service-role-only tables.
-- RLS was already enabled (default deny). Explicit rejection policies make
-- that intent visible to the linter. Service role still bypasses RLS.
-- Idempotent. Safe to re-run.

DO $$
DECLARE
  tbl text;
  pol_name text;
  deny_tables text[] := ARRAY[
    'api_access_events',
    'api_rate_limits',
    'auth_sessions',
    'billing_customers',
    'billing_intro_attempts',
    'billing_intro_redemptions',
    'billing_subscriptions',
    'billing_webhook_events'
  ];
BEGIN
  FOREACH tbl IN ARRAY deny_tables
  LOOP
    IF to_regclass('public.' || tbl) IS NULL THEN
      RAISE NOTICE '078: public.% missing; skip RLS policy', tbl;
      CONTINUE;
    END IF;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);

    pol_name := tbl || '_no_public_access';
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol_name, tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)',
      pol_name,
      tbl
    );
  END LOOP;
END $$;
