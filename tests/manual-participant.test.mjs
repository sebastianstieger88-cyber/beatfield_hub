import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../app.js', import.meta.url),'utf8');
const handler=source.slice(source.indexOf('async function handleParticipantCreate('),source.indexOf('async function handleParticipantDelete('));
test('manual Saturday entrant uses the selected session date and Season before database insert',async()=>{
  let inserted;
  const messages=[];
  const context={
    state:{attendanceSeasonId:'old-season',supabase:{from:()=>({insert:payload=>{inserted=payload;return {select:()=>({single:async()=>({error:{message:'stop after insert inspection'}})})};}})}},
    getSelectedCourse:()=>({id:'saturday',weekday:'Samstag'}),canEditCourse:()=>true,isAdmin:()=>true,
    getSessionForCourseAndDate:(id,date)=>{assert.equal(id,'saturday');assert.equal(date,'2026-11-21');return {season_id:'st-martin',session_date:date};},
    getEffectiveAttendanceDate:()=> '2026-11-21',getDefaultSeasonId:()=> 'default',normalizeWeekdayLabel:v=>v,
    participantForm:{},FormData:class {get(key){return key==='fullName'?'Rita Schmidt':'';}},
    notify:message=>messages.push(message),getFriendlySupabaseMessage:err=>err.message,console,
  };
  await vm.runInNewContext(handler+';handleParticipantCreate({preventDefault(){}})',context);
  assert.equal(inserted.full_name,'Rita Schmidt');
  assert.equal(inserted.season_id,'st-martin');
  assert.equal(inserted.start_date,'2026-11-21');
  assert.equal(inserted.selected_days[0],'Samstag');
  assert.equal(messages[0],'stop after insert inspection');
});
