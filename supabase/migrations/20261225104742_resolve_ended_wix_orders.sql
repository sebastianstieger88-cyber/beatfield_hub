-- Natural expiry is not a cancellation or a payment failure. Resolve the
-- import journal only; never create, delete or alter historical participation.
do $migration$
declare definition text; needle text := $needle$    elsif incoming->>'action'='ignore' then$needle$;
begin
  -- Some isolated membership-only fixtures do not contain the legacy importer.
  if to_regprocedure('public.wix_apply_import(jsonb)') is null then return; end if;
  definition := pg_get_functiondef('public.wix_apply_import(jsonb)'::regprocedure);
  if position('Natural expiry preserves historical participation' in definition)>0 then return; end if;
  if position(needle in definition)=0 then raise exception 'Unexpected legacy importer definition; review before applying.'; end if;
  definition := replace(definition,needle,$replacement$    elsif v_kind='plan' and incoming->>'source_status'='ENDED' and incoming->>'action'='review'
      and (incoming#>>'{revenue_source,paymentStatus}'='PAID'
        or (incoming#>>'{revenue_source,paymentStatus}' is null and v_target is null)) then
      -- Natural expiry preserves historical participation and recorded revenue.
      v_status:='ignored';
      v_message:=case when v_target is not null
        then 'Preisplan regulär beendet. Bestehende Buchung, Zahlungen und Anwesenheiten bleiben unverändert.'
        else 'Historischer Preisplan regulär beendet. Kein neuer Kurseintrag angelegt.' end;
$replacement$ || needle);
  execute definition;
end $migration$;
