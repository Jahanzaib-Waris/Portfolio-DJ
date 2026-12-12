-- DB-05: quote requests now come only through the quote-submit Edge Function (Turnstile check, service role).
-- Apply AFTER quote-submit and the new site are deployed and TURNSTILE_SECRET_KEY is set, or the form stops working.
-- The CHECK constraints and the cap trigger still apply to the function's inserts.
REVOKE INSERT ON public.quote_requests FROM anon, authenticated;
