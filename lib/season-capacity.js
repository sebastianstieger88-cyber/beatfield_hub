import {capacityColor, summarizeCapacity, DAYS} from './permanent-plans.js';
import {bookingAccessForDate} from './booking-access.js';

// Every count is derived from one actual attendance session, never from a
// calendar-week estimate. This also supports shortened/shifted holiday seasons.
export function sessionCapacity(session, data) {
  const course = data.courses.find(c => c.id === session.course_id);
  const location = data.locations.find(l => l.id === course?.location_id);
  const capacity = course?.capacity_override ?? location?.capacity;
  if (!Number.isInteger(capacity) || capacity < 1) return {session_id:session.id,weekday:course?.weekday,free:null,configuration_missing:true};
  const counts = {confirmed_member:0,reserved_member:0,flex:0,trial:0,dropin:0,corporate:0,manual:0,beat_out_release:0};
  const occupied = new Set();
  const bookings = new Map(data.bookings.map(b => [b.id,b]));
  const participants = new Map(data.participants.map(p => [p.id,p]));
  function addParticipant(p,moved=false) {
    const booking = bookings.get(p.season_booking_id);
    if (!bookingAccessForDate(booking,session.session_date,moved?null:course.weekday,data))return;
    const key = p.id;
    if (occupied.has(key)) return;
    if (data.beatOuts.some(b => b.session_id === session.id && b.participant_id === p.id)) { counts.beat_out_release++; return; }
    if (data.exclusions.some(e => e.session_id === session.id && e.participant_id === p.id)) return;
    if (data.overrides.some(o => o.source_session_id === session.id && o.participant_id === p.id)) return;
    occupied.add(key);
    const model = data.entitlements.find(e => e.season_booking_id === p.season_booking_id)?.model;
    counts[model === 'MEMBER' ? 'confirmed_member' : model === 'FLEX' ? 'flex' : 'manual']++;
  }
  for (const p of data.participants.filter(p => p.course_id === session.course_id && p.season_id === session.season_id)) addParticipant(p);
  for (const o of data.overrides.filter(o => o.target_session_id === session.id)) {
    const p = participants.get(o.participant_id);
    if (p) addParticipant(p,true);
  }
  const active = b => !['storniert','canceled','abgesagt','konvertiert','nicht erschienen','no_show'].includes(b.status) && !b.archived_at;
  for (const trial of data.trials.filter(t => t.attendance_session_id === session.id && active(t) && !t.converted_participant_id)) { occupied.add(`trial:${trial.id}`);counts.trial++; }
  for (const b of data.dropins.filter(t => t.attendance_session_id === session.id && active(t))) {
    if (b.converted_participant_id && occupied.has(b.converted_participant_id)) continue;
    occupied.add(`dropin:${b.id}`); counts[['egym','hansefit'].includes(b.booking_provider) ? 'corporate' : 'dropin']++;
  }
  for (const r of data.reservations.filter(r => r.season_id === session.season_id && r.location_id === course.location_id && r.days.includes(course.weekday) && ['reserved','payment_pending'].includes(r.status) && !r.season_booking_id)) {
    const key = `reservation:${r.membership_id}`;
    if (!occupied.has(key)) { occupied.add(key);counts.reserved_member++; }
  }
  const used = occupied.size, free = capacity - used;
  return {session_id:session.id,session_date:session.session_date,season_id:session.season_id,course_id:course.id,location_id:location.id,weekday:course.weekday,
    capacity,...counts,occupied:used,free,percent:Math.round(used/capacity*100),color:capacityColor(free)};
}
export function seasonAvailability(rows) {
  if (rows.some(r => r.configuration_missing)) return {ready:false,days:[],combinations:[]};
  const days = summarizeCapacity(rows);
  const combinations = [[DAYS[0]],[DAYS[1]],[DAYS[2]],[DAYS[0],DAYS[1]],[DAYS[0],DAYS[2]],[DAYS[1],DAYS[2]],DAYS]
    .map(selected => ({package_type:['1x TRAIN','2x BEAT','3x REPEAT'][selected.length-1],days:selected,
      available:selected.every(day => days.find(d => d.day === day)?.available),
      free:Math.min(...selected.map(day => days.find(d => d.day === day)?.free ?? 0))}));
  return {ready:true,days,combinations};
}
