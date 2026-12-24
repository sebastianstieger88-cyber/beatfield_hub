import test from 'node:test';
import assert from 'node:assert/strict';
import {bookingAccessForDate,membershipBadge} from '../lib/booking-access.js';
const booking={id:'synthetic',selected_days:['Mittwoch'],start_date:'2027-01-04'};
test('dated day changes preserve earlier days and exclude newly created course rows from past dates',()=>{
  const data={windows:[{season_booking_id:'synthetic',valid_from:'2027-01-15',days:['Samstag']}]};
  assert.equal(bookingAccessForDate(booking,'2027-01-13','Mittwoch',data),true);
  assert.equal(bookingAccessForDate(booking,'2027-01-13','Samstag',data),false);
  assert.equal(bookingAccessForDate(booking,'2027-01-16','Samstag',data),true);
  assert.equal(bookingAccessForDate(booking,'2027-01-20','Mittwoch',data),false);
});
test('contract blocks apply only to their dates and never mutate historical records',()=>{
  const data={blocks:[{season_booking_id:'synthetic',active:true,valid_from:'2027-01-15',valid_until:'2027-01-20'}]};
  assert.equal(bookingAccessForDate(booking,'2027-01-13','Mittwoch',data),true);
  assert.equal(bookingAccessForDate(booking,'2027-01-16','Samstag',data),false);
  assert.equal(bookingAccessForDate(booking,'2027-01-23','Samstag',data),true);
  assert.deepEqual(booking.selected_days,['Mittwoch']);
});
test('FLEX MEMBER labels are linked by booking IDs, not matching names',()=>{
  const data={entitlements:[{season_booking_id:'synthetic',model:'MEMBER',membership_id:'member'}],memberships:[{id:'member',status:'cancel_at_end'}]};
  assert.equal(membershipBadge('synthetic',data),'MEMBER · Gekündigt zum Laufzeitende');assert.equal(membershipBadge('other',data),'');
});
