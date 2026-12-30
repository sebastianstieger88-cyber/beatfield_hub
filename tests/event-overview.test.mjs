import test from 'node:test';
import assert from 'node:assert/strict';
import {renderEventOverview} from '../lib/event-overview.js';

test('event overview separates dated events, keeps their own rosters and leaves source data intact',()=>{
 const courses=[{id:'regular',name:'Montag'},{id:'waldniel',name:'RE:START Waldniel',special_date:'2027-01-10',time:'10:00',location:'Kaiserpark'},{id:'brueggen',name:'RE:START Brüggen',special_date:'2027-01-03',time:'10:00',location:'Basketballplatz'}];
 const rosters={brueggen:[{full_name:'Berta'},{full_name:'Anna'}],waldniel:[{full_name:'Clara'}]};
 const before=JSON.stringify({courses,rosters});
 const html=renderEventOverview(courses,c=>({participants:rosters[c.id],presentCount:0,openCount:rosters[c.id].length}),x=>x);
 assert.ok(html.indexOf('RE:START Brüggen')<html.indexOf('RE:START Waldniel'));
 assert.match(html,/2 Teilnehmende/);assert.match(html,/1 Teilnehmende/);
 assert.doesNotMatch(html,/data-event-course="regular"/);assert.match(html,/data-event-course="waldniel"/);
 assert.equal(JSON.stringify({courses,rosters}),before);
});
test('event names and participant names cannot inject HTML; empty events retain their attendance link',()=>{
 const html=renderEventOverview([{id:'one',name:'<script>bad</script>',special_date:'2027-01-03'}],()=>({participants:[{full_name:'<img onerror="bad">'}],presentCount:0,openCount:1}),x=>x);
 assert.doesNotMatch(html,/<script>|<img/);assert.match(html,/&lt;img/);
 assert.match(renderEventOverview([{id:'empty',special_date:'2027-01-10'}],()=>({participants:[],presentCount:0,openCount:0}),x=>x),/Noch keine Anmeldungen/);
});
