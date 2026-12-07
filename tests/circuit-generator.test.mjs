import test from 'node:test';
import assert from 'node:assert/strict';
import {CIRCUIT_FOCUS, generateCircuit, exerciseFocus, circuitEquipment} from '../lib/circuit-generator.js';
const library = CIRCUIT_FOCUS.map((focus,index) => ({id:String(index),title:focus,focus,equipment:'Eigengewicht',difficulty:'mittel'}));
// Legacy library spells Squat as Squad and plyometrics as Plyometrisch.
library[3].focus = 'Plyometrisch'; library[6].focus = 'Squad';
test('seven unique stations respect every assigned focus and legacy aliases', () => {
  const {stations,error} = generateCircuit(library);
  assert.equal(error, undefined); assert.equal(new Set(stations.map(s=>s.exercise.id)).size,7);
  assert.deepEqual(stations.map(s=>s.focus),CIRCUIT_FOCUS);
  stations.forEach(s => assert.ok(exerciseFocus(s.exercise).includes(s.focus)));
});
test('equipment filters, archives and missing metadata are strict', () => {
  const data = [...library, {id:'bad',focus:'Pull',equipment:'Superband',notion_archived:true}];
  assert.equal(generateCircuit(data,{equipment:[]}).stations.length,0);
  assert.match(generateCircuit(data.filter(e=>e.focus!=='Pull'),{equipment:['Eigengewicht','Superband']}).error,/Pull/);
  const missing = library.map(e=>e.focus==='Pull'?{...e,equipment:null}:e);
  assert.match(generateCircuit(missing).error,/Pull/);
  assert.ok(circuitEquipment(data).every(e=>e!=='Superband'));
});
test('multi-equipment exercises require all listed equipment', () => {
  const data = library.map(e=>e.focus==='Pull'?{...e,equipment:'Eigengewicht, Superband'}:e);
  assert.match(generateCircuit(data,{equipment:['Eigengewicht']}).error,/Pull/);
  assert.equal(generateCircuit(data,{equipment:['Eigengewicht','Superband']}).stations.length,7);
});
test('level uses difficulty, never legacy muscle group level or variant tags', () => {
  const data = library.map(e=>({...e,difficulty:null,level:'leicht',tags:['easy']}));
  assert.equal(generateCircuit(data,{level:'beginner'}).stations.length,0);
  assert.equal(generateCircuit(data).stations.length,7);
  assert.equal(generateCircuit(library,{level:'beginner'}).stations.length,7);
});
test('matching finds a full solution despite overlapping movement patterns', () => {
  const data = library.filter(e=>e.focus!=='Push').map(e=>e.focus==='Core'?{...e,focus:'Core, Push'}:e);
  data.push({id:'extra-core',focus:'Core',equipment:'Eigengewicht'});
  const result = generateCircuit(data,{random:()=>0});
  assert.equal(result.stations[1].exercise.id,'0');
  assert.equal(result.stations[0].exercise.id,'extra-core');
  assert.ok(generateCircuit(data.filter(e=>e.id!=='extra-core')).error);
});
test('regeneration favours fresh exercises without breaking focus constraints', () => {
  const doubled = [...library,...library.map(e=>({...e,id:`new-${e.id}`}))];
  assert.ok(generateCircuit(doubled,{previousIds:library.map(e=>e.id),random:()=>0}).stations.every(s=>s.exercise.id.startsWith('new-')));
});
