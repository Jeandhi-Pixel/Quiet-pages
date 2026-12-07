import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const R=vm.runInNewContext(read('spaces.js')+'\nQuietSpaces;', {Date,Math,Number,String,Array,Object});
const P=vm.runInNewContext(read('progress.js')+'\nQuietProgress;', {Date,Math,Number,String,Array,Object,Intl,QuietSpaces:R});
const Memory=vm.runInNewContext(read('memory.js')+'\nQuietMemory;', {Date,Math,Number,String,Array,Object,Intl});

test('a pre-Memory encrypted vault gets an empty Memory while keeping everything else',()=>{
  assert.equal(Memory.initial().items.length,0);
  assert.equal(Memory.normalize(undefined).items.length,0);
  const raw={version:1,items:[
    {id:1200000001,title:'Dentist appointment',type:'note',details:'Bring ID',done:true,
     reminder:{mode:'none'}},
    {id:1200000002,title:'Look at daily task',type:'task',done:true,reminder:{mode:'daily',time:'09:30',title:'Plan',message:'Check my plans'}},
    {id:1200000002,title:'Duplicate',type:'task'},
    {id:1200000003,title:'Invalid schedule',type:'note',reminder:{mode:'daily',time:'36:99'}}
  ]};
  const v=Memory.normalize(raw);
  assert.equal(v.items.length,3);
  assert.equal(v.items[0].type,'note');
  assert.equal(v.items[0].done,false);
  assert.equal(v.items[1].done,true);
  assert.equal(v.items[1].reminder.message,'Check my plans');
  assert.equal(v.items[2].reminder.mode,'none');
});

test('Memory schedules one hour, precise future date and recurring local daily time',()=>{
  const now=new Date();
  const hour=new Date(now.getTime()+60*60*1000).toISOString();
  const future=new Date(now.getTime()+13*24*60*60*1000).toISOString();
  const items=[
    {id:1200000031,type:'task',title:'Take document',done:false,reminder:{mode:'hour',at:hour,title:'My notification',message:'Take the document.'}},
    {id:1200000032,type:'note',title:'Remember the concert',done:false,reminder:{mode:'once',at:future,title:'Concert night',message:'Get your tickets.'}},
    {id:1200000033,type:'task',title:'Daily review',done:false,reminder:{mode:'daily',time:'18:45',title:'Review',message:'Review my tasks.'}},
    {id:1200000034,type:'task',title:'Finished',done:true,reminder:{mode:'daily',time:'17:00'}},
  ];
  const result=Memory.build(items,now);
  assert.equal(result.length,3);
  assert.deepEqual(Array.from(result,x=>x.id),[1200000031,1200000032,1200000033]);
  assert.equal(result[0].title,'My notification');
  assert.equal(result[0].body,'Take the document.');
  assert.equal(result[0].isExactNotification,false);
  assert.equal(result[0].schedule.at.getTime(),new Date(hour).getTime());
  assert.equal(result[1].schedule.at.getTime(),new Date(future).getTime());
  assert.equal(result[2].schedule.on.hour,18);
  assert.equal(result[2].schedule.on.minute,45);
  assert.equal(Memory.build([{...items[0],reminder:{...items[0].reminder,at:new Date(now.getTime()-1000).toISOString()}}],now).length,0);
});

test('gold requires real written journal, all due care, planned movement, meditation; sick days excluded',()=>{
  const s=R.initial();
  const d=new Date();
  d.setHours(12,0,0,0);
  while(d.getDay()!==4||d<=new Date())d.setDate(d.getDate()+1);
  const key=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const v={version:1,entries:{[key]:{title:'',body:'I wrote a few thoughts',mood:null,sick:false}},routines:s};
  const requirements=R.dayRequirements(s,key);
  assert.ok(requirements.skincareKeys.length>0);
  assert.equal(requirements.workout,'b');
  assert.equal(requirements.workoutKeys.length,4);
  s.meditations[key]=15;
  for(const k of [...requirements.skincareKeys,...requirements.workoutKeys])s.log[k]='done';
  assert.equal(P.day(v,key).golden,true);
  assert.equal(P.monthStats(v,d.getFullYear(),d.getMonth()).golden,1);
  s.log[requirements.skincareKeys[0]]='skipped';
  assert.equal(P.day(v,key).golden,false);
  s.log[requirements.skincareKeys[0]]='done';
  v.entries[key].body='';
  v.entries[key].mood='good';
  assert.equal(P.day(v,key).golden,false,'mood-only is not a written journal');
  v.entries[key].title='Written note';
  assert.equal(P.day(v,key).golden,true);
  v.entries[key].sick=true;
  assert.equal(P.day(v,key).golden,false);
});

test('a real rest day needs no workout; adding a workout makes it a required activity',()=>{
  const s=R.initial();
  const d=new Date();d.setHours(12,0,0,0);
  while(d.getDay()!==3||d<=new Date())d.setDate(d.getDate()+1);
  const key=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const v={entries:{[key]:{title:'Journal',body:'',mood:null,sick:false}},routines:s};
  s.meditations[key]=10;
  let req=R.dayRequirements(s,key);
  assert.equal(req.workout,'rest');
  for(const k of req.skincareKeys)s.log[k]='done';
  assert.equal(P.day(v,key).golden,true);
  s.workoutOverrides[key]='a';
  req=R.dayRequirements(s,key);
  assert.equal(req.workoutKeys.length,4);
  assert.equal(P.day(v,key).golden,false);
  for(const k of req.workoutKeys)s.log[k]='done';
  assert.equal(P.day(v,key).golden,true);
});

function makeApp(){
  const elements=new Map(),alerts=[],calls={request:0,save:0,schedule:0,cancel:[]};
  function el(tag='div'){
    return {tagName:tag,children:[],dataset:{},value:'',textContent:'',hidden:false,
      disabled:false,className:'',listeners:{},style:{},
      addEventListener(name,fn){this.listeners[name]=fn;},
      replaceChildren(...children){this.children=[...children];},
      append(...children){this.children.push(...children);},
      focus(){},setAttribute(){},closest(){return null;}
    };
  }
  const get=id=>{if(!elements.has(id))elements.set(id,el());return elements.get(id);};
  const plugin={
    async getPending(){return {notifications:[...pending]};},
    async cancel({notifications}){calls.cancel.push(...notifications.map(x=>x.id));const removed=new Set(notifications.map(x=>x.id));pending=pending.filter(x=>!removed.has(x.id));},
    async schedule({notifications}){calls.schedule++;pending.push(...notifications);return {notifications};},
    async checkPermissions(){return {display:permission};},
    async requestPermissions(){calls.request++;permission='granted';return {display:permission};}
  };
  let pending=[{id:202612073},{id:1900000001}];
  let permission='prompt';
  const vault={version:1,entries:{},routines:R.initial(),memory:Memory.initial()};
  const ctx={Date,Math,Number,String,Array,Object,Intl,document:{
    getElementById:get,createElement:el,addEventListener(){}},
    globalThis:{QuietSpacesNative:true,Capacitor:{Plugins:{LocalNotifications:plugin}}},
    setTimeout,clearTimeout,confirm:()=>true};
  const M=vm.runInNewContext(read('memory.js')+'\nQuietMemory;',ctx);
  M.bind({getVault:()=>vault,save:async()=>{calls.save++;},toast:m=>alerts.push(m)});
  M.unlocked();
  const click=id=>get(id).listeners.click();
  const submit=async()=>{
    get('spaces-memory-form').listeners.submit({preventDefault(){}});
    await new Promise(done=>setTimeout(done,35));
  };
  const clickItem=async(id,action)=>{
    get('spaces-memory-list').listeners.click({target:{closest:()=>({dataset:{memoryId:String(id),memoryAction:action}})}});
    await new Promise(done=>setTimeout(done,35));
  };
  return {M,get,click,submit,clickItem,vault,calls,alerts,pending:()=>pending};
}

test('saving, editing, completing and deleting a Memory task integrates with native scheduling but not routine alarms',async()=>{
  const v=makeApp();
  assert.equal(v.calls.request,0,'startup must not request Android notification permission');
  v.click('spaces-memory-add');
  v.get('spaces-memory-title').value='Renew a membership';
  v.get('spaces-memory-details').value='Bring the card.';
  v.get('spaces-memory-reminder').value='hour';
  v.get('spaces-memory-reminder').listeners.change();
  v.get('spaces-memory-notification-title').value='A useful reminder';
  v.get('spaces-memory-notification-message').value='Membership renewal today.';
  const start=Date.now();
  await v.submit();
  assert.equal(v.calls.request,1,'permission prompt occurs only after user submits scheduled memory');
  assert.equal(v.vault.memory.items.length,1);
  const saved=v.vault.memory.items[0];
  assert.equal(saved.title,'Renew a membership');
  assert.equal(saved.reminder.message,'Membership renewal today.');
  assert.ok(new Date(saved.reminder.at).getTime()>=start+60*60*1000);
  assert.equal(v.pending().find(x=>x.id===saved.id)?.body,'Membership renewal today.');
  assert.ok(v.pending().some(x=>x.id===202612073));
  assert.ok(v.pending().some(x=>x.id===1900000001));
  await v.clickItem(saved.id,'toggle');
  assert.equal(v.vault.memory.items[0].done,true);
  assert.ok(!v.pending().some(x=>x.id===saved.id),'completed task future reminders cancelled');
  await v.clickItem(saved.id,'toggle');
  assert.ok(v.pending().some(x=>x.id===saved.id),'reopened task reminder restored if future');
  await v.clickItem(saved.id,'delete');
  assert.equal(v.vault.memory.items.length,0);
  assert.ok(!v.pending().some(x=>x.id===saved.id));
  assert.ok(v.pending().some(x=>x.id===202612073));
});
