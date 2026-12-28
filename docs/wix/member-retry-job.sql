-- PREPARED ONLY. Do not execute against production without a separate release.
-- Requires pg_cron, pg_net and Supabase Vault. No secret value in the cron command.
-- Store the same >=32-character MEMBER_CRON_SECRET in Vercel and Vault's
-- member_retry_cron_secret through the authorized secret setup at release time.
-- This transaction creates/updates the schedule INACTIVE; it cannot start imports.
begin;
do $setup$
declare job bigint;
begin
 job:=cron.schedule('beatfield-member-payment-retry','*/5 * * * *',$job$
  do $request$
  declare token text;
  begin
   select decrypted_secret into strict token from vault.decrypted_secrets
    where name='member_retry_cron_secret';
   if length(token)<32 then raise exception 'MEMBER retry credential not configured'; end if;
   perform net.http_get(
    url:='https://project-exd6c.vercel.app/api/wix-member-reconcile',
    headers:=jsonb_build_object('Authorization','Bearer '||token),
    timeout_milliseconds:=55000
   );
  end $request$;
 $job$);
 perform cron.alter_job(job,active:=false);
end $setup$;
commit;
-- Later activation is a separate approved operation: enable only this named job
-- after deploying the inbox migration/handler and passing the single-order gate.
-- Monitor cron.job_run_details AND net._http_response: an enqueued HTTP request
-- is not proof of an HTTP 200 response or a confirmed course enrollment.

