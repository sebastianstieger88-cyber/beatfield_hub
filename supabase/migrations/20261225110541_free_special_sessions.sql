begin;
alter table public.courses add column special_date date;
comment on column public.courses.special_date is 'One-off free special; never generate recurring or Season sessions for this course.';
alter table public.drop_in_bookings drop constraint drop_in_bookings_provider_check;
alter table public.drop_in_bookings add constraint drop_in_bookings_provider_check
  check(booking_provider in ('dropin','egym','hansefit','special'));
alter table public.wix_mappings drop constraint wix_mappings_booking_type_check;
alter table public.wix_mappings add constraint wix_mappings_booking_type_check
  check(booking_type in ('season','dropin','trial','egym','hansefit','covered','special'));

create function public.validate_special_session() returns trigger language plpgsql set search_path='' as $$
declare expected date;begin
  select special_date into expected from public.courses where id=new.course_id;
  if expected is not null then
    if new.session_date<>expected then raise exception 'Dieses Special findet ausschließlich am % statt.',expected using errcode='23514';end if;
    new.season_id:=null;
  end if;
  return new;
end $$;
create trigger validate_special_session before insert or update of course_id,session_date,season_id on public.attendance_sessions
  for each row execute function public.validate_special_session();
create function public.validate_special_booking() returns trigger language plpgsql set search_path='' as $$
declare expected date;actual public.attendance_sessions;begin
  select special_date into expected from public.courses where id=new.course_id;
  if expected is not null or new.booking_provider='special' then
    select * into actual from public.attendance_sessions where id=new.attendance_session_id;
    if expected is null or new.booking_provider<>'special' or actual.id is null or actual.course_id<>new.course_id or actual.session_date<>expected then
      raise exception 'Kostenlose Specials benötigen die Buchungsart Special und ihren eigenen Trainingstermin.' using errcode='23514';
    end if;
  end if;
  return new;
end $$;
create trigger validate_special_booking before insert or update of course_id,attendance_session_id,booking_provider on public.drop_in_bookings
  for each row execute function public.validate_special_booking();
revoke all on function public.validate_special_session(),public.validate_special_booking() from public,anon,authenticated;
commit;
