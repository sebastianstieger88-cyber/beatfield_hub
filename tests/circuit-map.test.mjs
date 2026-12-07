import test from 'node:test';
import assert from 'node:assert/strict';
import {renderCircuitMap} from '../lib/circuit-map.js';
const selection = {template:'circuit',groupedStations:Array.from({length:7},(_,i)=>({station:i+1,items:[{id:`e${i}`,title:`Übung ${i+1}`,focus:'Core',equipment:'Eigengewicht'}]}))};
test('circular map exposes seven numbered exercise detail buttons',()=>{
  const html=renderCircuitMap(selection);
  assert.equal((html.match(/data-workout-exercise-detail=/g)||[]).length,7);
  assert.equal((html.match(/class="circuit-map-node/g)||[]).length,7);
  assert.match(html,/Station 7: Übung 7/);
  assert.match(html,/Eigengewicht/);
});
test('manual changes and empty stations show their actual data without misleading planned focus',()=>{
  const edited=structuredClone(selection); edited.groupedStations[1].items=[{id:'pull',title:'Rows',focus:'Pull'}]; edited.groupedStations[2].items=[null];
  const html=renderCircuitMap(edited);
  assert.match(html,/circuit-map-focus">Pull</);
  assert.match(html,/Noch frei/);
  assert.equal((html.match(/data-workout-exercise-detail=/g)||[]).length,6);
});
test('library content is escaped and Tabata preview is preserved',()=>{
  const edited=structuredClone(selection); edited.groupedStations[0].items[0]={id:'" onfocus="bad',title:'<img src=x>',focus:'Core',equipment:'<script>'};
  const html=renderCircuitMap(edited);
  assert.ok(!html.includes('<img')); assert.ok(!html.includes('<script>')); assert.match(html,/&lt;img/);
  assert.equal(renderCircuitMap({...selection,template:'tabata'}),'');
});
