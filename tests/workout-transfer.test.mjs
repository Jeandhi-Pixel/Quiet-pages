import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../spaces.js',import.meta.url),'utf8');

function setup() {
  const elements=new Map(), messages=[];
  const makeNode=(name='div')=>({
    nodeName:name,children:[],listeners:{},style:{},dataset:{},className:'',value:'',
    checked:false,disabled:false,hidden:false,textContent:'',
    classList:{add(){},remove(){}},
    append(...items){this.children.push(...items);},
    replaceChildren(...items){this.children=[...items];},
    setAttribute(){},focus(){},
    addEventListener(name,handler){this.listeners[name]=handler;},
    querySelectorAll(){return [];}
  });
  const get=id=>{
    if(!elements.has(id))elements.set(id,makeNode());
    return elements.get(id);
  };
  const document={
    getElementById:get,
    createElement:tag=>makeNode(tag),
    querySelectorAll:()=>[]
  };
  const Q=vm.runInNewContext(source+'\nQuietSpaces;',{
    Date,Math,Number,String,Array,Object,Intl,document,
    ExerciseGuide:{panel(){return null;}},
    confirm(message){messages.push('CONFIRM: '+message);return setup.confirmResult;}
  });
  const state=Q.initial();
  const sickDates=new Set(['2026-11-30']);
  let saves=0,refreshes=0;
  Q.bind({
    getState:()=>state,isSick:date=>sickDates.has(date),
    save:async()=>{saves++;},
    toast:message=>messages.push(message),
    onRoutinesChanged:()=>{refreshes++;}
  });
  function select(date){
    get('spaces-date').listeners.change({target:{value:date}});
  }
  function click(id){get(id).listeners.click();}
  async function submit(){
    get('spaces-workout-transfer-form').listeners.submit({preventDefault(){}});
    await new Promise(resolve=>setTimeout(resolve,15));
  }
  function destination(date){
    get('spaces-workout-target').value=date;
    get('spaces-workout-target').listeners.change();
  }
  return {Q,state,get,click,select,submit,destination,messages,sickDates,
    stats:()=>({saves,refreshes})};
}
setup.confirmResult=true;

test('Move workout replaces the source date with rest, while preserving regular weekly plan',async()=>{
  const app=setup(),s=app.state;
  app.select('2026-12-03'); // Thursday normally Strength B.
  app.click('spaces-workout-move');
  assert.equal(app.get('spaces-workout-transfer-form').hidden,false);
  assert.match(app.get('spaces-workout-source').textContent,/Strength B/);
  app.destination('2026-12-05'); // Saturday currently yoga.
  assert.match(app.get('spaces-workout-transfer-preview').textContent,/Yoga/);
  await app.submit();
  assert.equal(s.workoutOverrides['2026-12-03'],'rest');
  assert.equal(s.workoutOverrides['2026-12-05'],'b');
  assert.equal(app.get('spaces-date').value,'2026-12-05');
  assert.equal(s.plan.strengthB,4);
  assert.equal(app.stats().saves,1);
  assert.equal(app.stats().refreshes,1);
  assert.ok(app.messages.some(m=>m.startsWith('CONFIRM:')));
});

test('Move a workout off a sick day to the freed Thursday',async()=>{
  const app=setup(),s=app.state;
  app.select('2026-12-03');
  app.click('spaces-workout-move');
  app.destination('2026-12-05');
  await app.submit();
  app.select('2026-11-30'); // Monday marked sick: workout is hidden but movable.
  assert.equal(app.get('spaces-workout-move').disabled,false);
  app.click('spaces-workout-move');
  assert.match(app.get('spaces-workout-source').textContent,/Strength A/);
  app.destination('2026-12-03');
  assert.match(app.get('spaces-workout-transfer-preview').textContent,/available/);
  await app.submit();
  assert.equal(s.workoutOverrides['2026-11-30'],'rest');
  assert.equal(s.workoutOverrides['2026-12-03'],'a');
  assert.equal(s.workoutOverrides['2026-12-05'],'b');
  assert.equal(s.plan.strengthA,1);
  assert.equal(s.plan.strengthB,4);
  assert.equal(app.stats().saves,2);
});

test('Add a workout on a rest day without changing any other dates',async()=>{
  const app=setup(),s=app.state;
  app.select('2026-12-09'); // Wednesday rest.
  app.click('spaces-workout-add');
  assert.equal(app.get('spaces-workout-kind-row').hidden,false);
  app.get('spaces-workout-kind').value='yoga';
  app.destination('2026-12-09');
  await app.submit();
  assert.equal(s.workoutOverrides['2026-12-09'],'yoga');
  assert.equal(Object.keys(s.workoutOverrides).length,1);
  assert.equal(app.get('spaces-date').value,'2026-12-09');
  app.click('spaces-workout-reset');
  assert.equal(s.workoutOverrides['2026-12-09'],undefined);
});

test('Sick targets are rejected and occupied destinations require explicit confirmation',async()=>{
  const app=setup(),s=app.state;
  app.select('2026-12-09');
  app.click('spaces-workout-add');
  app.get('spaces-workout-kind').value='b';
  app.destination('2026-11-30');
  await app.submit();
  assert.equal(app.stats().saves,0);
  assert.ok(app.messages.some(m=>m.includes('marked sick')));
  setup.confirmResult=false;
  app.destination('2026-12-03'); // Strength B already scheduled.
  await app.submit();
  assert.equal(app.stats().saves,0);
  assert.equal(Object.keys(s.workoutOverrides).length,0);
  setup.confirmResult=true;
});

test('The exercise screen exposes both action buttons and a target date picker',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const css=readFileSync(new URL('../spaces.css',import.meta.url),'utf8');
  assert.match(html,/id="spaces-workout-move"[^>]*>Move this workout<\/button>/);
  assert.match(html,/id="spaces-workout-add"[^>]*>Add a workout<\/button>/);
  assert.match(html,/id="spaces-workout-target"[^>]*type="date"/);
  assert.match(html,/id="spaces-workout-transfer-form"/);
  assert.match(css,/\.spaces-workout-transfer-form\[hidden\]\{display:none\}/);
});
