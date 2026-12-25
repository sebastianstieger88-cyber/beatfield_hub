import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const extract=name=>{const start=source.indexOf(`function ${name}(`);return source.slice(start,source.indexOf('\nfunction ',start+1));};
const special={id:'special',special_date:'2027-01-03',weekday:'Sonntag'};
const context=vm.createContext({state:{courses:[special],sessions:[{id:'one',course_id:'special',session_date:'2027-01-03'}],dropInBookings:[]},getToday:()=> '2026-12-25',canEditCourse:()=>true});
vm.runInContext(['getUpcomingCourseDates','getMonthCourseDates','getSingleBookingLabel','getSingleBookingError','isSessionAlignedWithCourse'].map(extract).join('\n'),context);
test('special dates never recur and only align with their exact date',()=>{
 assert.deepEqual(Array.from(context.getUpcomingCourseDates(special,4)),['2027-01-03']);
 assert.deepEqual(Array.from(context.getMonthCourseDates(special,'2027-02')),[]);
 assert.equal(context.isSessionAlignedWithCourse({course_id:'special',session_date:'2027-01-10'}),false);
});
test('free special label and manual booking guard prevent paid-provider confusion',()=>{
 assert.equal(context.getSingleBookingLabel({booking_provider:'special'}),'Special · kostenlos');
 assert.equal(context.getSingleBookingError({booking_provider:'special',full_name:'Synthetic Person',attendance_session_id:'one'}),null);
 assert.match(context.getSingleBookingError({booking_provider:'dropin',full_name:'Synthetic Person',attendance_session_id:'one'}),/kostenlose Specials/);
});
test('free special attendance cannot inflate actual revenue',()=>{
 const start=source.indexOf('  function renderActualRevenue()');
 const end=source.indexOf("  document.querySelector('#revenueSeasonSelect')?.addEventListener",start);
 const cards={},breakdown={};
 const scope={document:{querySelector:id=>({'#revenueSeasonSelect':{value:'season'},'#revenueCards':cards,'#revenueBreakdown':breakdown})[id]},state:{seasons:[{id:'season',name:'Synthetic'}],seasonBookings:[],sessions:[{id:'one',season_id:'season'}],dropInBookings:Array.from({length:17},()=>({booking_provider:'special',attendance_session_id:'one',status:'teilgenommen'}))},euro:v=>v.toFixed(2),escape:v=>String(v),paidAmount:()=>null,bookingPackageRevenue:()=>0};
 vm.runInNewContext(source.slice(start,end)+'\nrenderActualRevenue();',scope);
 assert.match(cards.innerHTML,/0.00/);assert.doesNotMatch(cards.innerHTML,/255.00/);
});
