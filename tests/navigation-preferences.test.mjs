import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {readNavigationPreferences,writeNavigationPreferences} from '../lib/navigation-preferences.js';
test('menu and group preferences survive a fresh read, including explicit closure',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 writeNavigationPreferences(storage,{menuOpen:true,groups:{training:true,campus:false}});
 assert.equal(readNavigationPreferences(storage).menuOpen,true);assert.equal(readNavigationPreferences(storage).groups.training,true);
 writeNavigationPreferences(storage,{menuOpen:false,groups:{training:false}});
 assert.equal(readNavigationPreferences(storage).menuOpen,false);assert.equal(readNavigationPreferences(storage).groups.training,false);
});
test('malformed or unavailable storage cannot break navigation',()=>{
 for(const storage of [undefined,{getItem:()=>'{invalid'},{getItem:()=>{throw Error('disabled');}}])assert.equal(readNavigationPreferences(storage).menuOpen,false);
 assert.doesNotThrow(()=>writeNavigationPreferences({setItem:()=>{throw Error('full');}},{menuOpen:true}));
 assert.equal(readNavigationPreferences({getItem:()=>'{"menuOpen":"true","groups":{"training":"true"}}'}).groups.training,false);
});
test('selecting a compact page closes its overlay; desktop navigation stays open',()=>{
 const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const start=source.indexOf('function closeCompactNavigation()');
 const fn=source.slice(start,source.indexOf('\nfunction ',start+1));
 for(const compact of [false,true]){
  const calls=[];
  vm.runInNewContext(fn+'\ncloseCompactNavigation();',{isCompactViewport:()=>compact,appNav:{classList:{remove:()=>calls.push('closed')}},navToggleBtn:{setAttribute:(key,value)=>calls.push(value)},saveNavigationState:()=>calls.push('saved')});
  assert.deepEqual(calls,compact?['closed','false','saved']:[]);
 }
});
