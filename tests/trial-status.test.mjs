import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const openFn=source.slice(source.indexOf('function getOpenTrialRequests()'),source.indexOf('function getTrialPipelineMeta('));
const updateFn=source.slice(source.indexOf('async function updateTrialStatus('),source.indexOf('async function handleTrialDelete('));
test('completed trials disappear from dashboard open requests',()=>{
  const state={sessions:[],trialRequests:['angefragt','gebucht','teilgenommen','konvertiert','abgesagt'].map(status=>({id:status,status}))};
  const ids=vm.runInNewContext(openFn+';getOpenTrialRequests().map(t=>t.id)',{state});
  assert.equal(ids.join(','),'angefragt,gebucht');
});
test('verified attendance updates local trial and renders; rejected writes never report success',async()=>{
  for(const fail of [false,true]){
    let renders=0;const messages=[];
    const state={trialRequests:[{id:'trial',status:'gebucht'}],supabase:{from:()=>({update:()=>({eq:()=>({select:()=>({single:async()=>fail?{error:{message:'Denied'}}:{data:{id:'trial',status:'teilgenommen'}}})})})})}};
    await vm.runInNewContext(updateFn+';updateTrialStatus("trial","teilgenommen")',{state,render:()=>renders++,notify:m=>messages.push(m),markOptimisticVisibility:()=>{}});
    assert.equal(state.trialRequests[0].status,fail?'gebucht':'teilgenommen');
    assert.equal(renders,fail?0:1);
    assert.equal(messages.length,1);
  }
});
