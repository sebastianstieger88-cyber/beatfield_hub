import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const filter=source.slice(source.indexOf('function getFilteredSpecials()'),source.indexOf('function getFilteredMusic()'));
const normalize=source.slice(source.indexOf('function normalizeSpecialDescription('),source.indexOf('function renderSpecials()'));
const state={specials:[{id:1,title:'Outdoor',description:'AMRAP'},{id:2,title:'Outdoor',description:'PARTNER-SPECIAL'},{id:3,title:'Indoor',description:'  amrap  '},{id:4,title:'Outdoor',description:null}],specialsSearch:'',specialsDescription:''};
function results(){const context={state};vm.createContext(context);vm.runInContext(normalize+filter+';result=getFilteredSpecials().map(s=>s.id);',context);return Array.from(context.result);}
test('description filter matches uploaded descriptions ignoring whitespace and case',()=>{state.specialsDescription='Amrap';assert.deepEqual(results(),[1,3]);});
test('description and free text search combine',()=>{state.specialsSearch='Outdoor';assert.deepEqual(results(),[1]);state.specialsDescription='PARTNER-SPECIAL';assert.deepEqual(results(),[2]);});
test('all descriptions includes entries without a description',()=>{state.specialsSearch='';state.specialsDescription='';assert.deepEqual(results(),[1,2,3,4]);});
