import test from 'node:test';
import assert from 'node:assert/strict';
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
