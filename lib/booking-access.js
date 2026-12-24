export function bookingAccessForDate(booking,date,weekday,{windows=[],blocks=[]}={}){
  if(!booking||!date)return true;
  if(booking.start_date&&date<booking.start_date)return false;
  if(blocks.some(b=>b.season_booking_id===booking.id&&b.active&&b.valid_from<=date&&(!b.valid_until||date<=b.valid_until)))return false;
  const changes=windows.filter(w=>w.season_booking_id===booking.id);
  if(!changes.length||!weekday)return true;
  const current=changes.filter(w=>w.valid_from<=date).sort((a,b)=>b.valid_from.localeCompare(a.valid_from))[0];
  return (current?.days??booking.selected_days??[]).includes(weekday);
}
export function membershipBadge(bookingId,{entitlements=[],memberships=[]}={}){
  const entitlement=entitlements.find(e=>e.season_booking_id===bookingId);if(!entitlement)return '';
  const member=memberships.find(m=>m.id===entitlement.membership_id);
  const statuses={active:'Aktiv',scheduled:'Geplant',renewal_reserved:'Vorgemerkt',pending_payment:'Zahlung ausstehend',failed:'Zahlung fehlgeschlagen',paused:'Pausiert',cancel_at_end:'Gekündigt zum Laufzeitende',ended:'Beendet',review:'Prüfung erforderlich'};
  return `${entitlement.model}${member?` · ${statuses[member.status]??member.status}`:''}`;
}
