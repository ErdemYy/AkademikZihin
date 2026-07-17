-- Service-only RPCs already enforce the service_role claim in their bodies.
-- Remove the broader default/authenticated EXECUTE grants as defense in depth
-- and to keep these endpoints out of the signed-in Data API surface.
revoke all on function public.analytics_snapshot_for_user(uuid, text, timestamptz)
  from public, anon, authenticated;
revoke all on function public.claim_analytics_job(uuid, text)
  from public, anon, authenticated;
revoke all on function public.complete_analytics_job(uuid, uuid, text, text, text)
  from public, anon, authenticated;
revoke all on function public.fail_analytics_job(uuid, uuid, text)
  from public, anon, authenticated;
revoke all on function public.recover_stale_study_sessions(interval)
  from public, anon, authenticated;

grant execute on function public.analytics_snapshot_for_user(uuid, text, timestamptz)
  to service_role;
grant execute on function public.claim_analytics_job(uuid, text)
  to service_role;
grant execute on function public.complete_analytics_job(uuid, uuid, text, text, text)
  to service_role;
grant execute on function public.fail_analytics_job(uuid, uuid, text)
  to service_role;
grant execute on function public.recover_stale_study_sessions(interval)
  to service_role;
