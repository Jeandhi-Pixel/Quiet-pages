import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {TextEncoder,TextDecoder} from 'node:util';

const get=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const routines=vm.runInNewContext(get('spaces.js')+'\nQuietSpaces;', {Date,Math,Number,String,Array,Object});
const progress=vm.runInNewContext(get('progress.js')+'\nQuietProgress;', {Date,Math,Number,String,Array,Object,Intl});
const notifications=vm.runInNewContext(get('notifications.js')+'\nQuietNotifications;', {Date,Math,Number,String,Array,Object});
const memory=vm.runInNewContext(get('memory.js')+'\nQuietMemory;', {Date,Math,Number,String,Array,Object});

function appForEditor(){
  const els={
    'entry-title':{value:''},
    'entry-body':{value:''},
    'entry-sick':{checked:false},
    'delete-entry':{hidden:true},
    'entry-count':{textContent:''},
    'history-count':{textContent:''}
  };
  const doc={
    getElementById:id=>els[id],
    querySelector:()=>null,
    addEventListener:()=>{}
  };
  const app=vm.runInNewContext(get('app.js')+'\n({validateVault,captureEditor,seed(v,date){vault=v;selectedDate=date;unlocked=true;},})',
    {Date,Math,Number,String,Array,Object,Intl,TextEncoder,TextDecoder,
     QuietSpaces:routines,QuietMemory:memory,document:doc,setTimeout,clearTimeout});
  return {app,els};
}
const state=()=>{
  const s=routines.initial();
  s.settings.notificationsEnabled=true;
  return s;
};
const baseline={version:1,entries:{},routines:state()};

test('legacy encrypted journals migrate without losing entries, routines or logs',()=>{
  const {app}=appForEditor();
  const old={
    version:1,
    entries:{'2026-11-29':{title:'A rough day',body:'Resting',mood:'low'}},
    routines:routines.initial()
  };
  delete old.routines.workoutOverrides;
  const v=app.validateVault(old);
  assert.equal(v.entries['2026-11-29'].sick,false);
  assert.equal(v.entries['2026-11-29'].body,'Resting');
  assert.equal(Object.keys(v.routines.workoutOverrides).length,0);
  assert.equal(v.routines.products.length,old.routines.products.length);
});

test('checking Sick day saves an entry even with no title, body or mood, and clearing removes it',()=>{
  const {app,els}=appForEditor();
  const v={version:1,entries:{},routines:routines.initial()};
  app.seed(v,'2026-11-30');
  els['entry-sick'].checked=true;
  app.captureEditor();
  assert.equal(v.entries['2026-11-30'].sick,true);
  assert.equal(v.entries['2026-11-30'].body,'');
  assert.equal(els['delete-entry'].hidden,false);
  const flags=progress.day(v,'2026-11-30');
  assert.equal(flags.sick,true);
  assert.equal(flags.journal,false,'sick-only day is not miscounted as journaling');
  assert.equal(flags.active,false,'illness alone is not a completed activity');
  els['entry-sick'].checked=false;
  app.captureEditor();
  assert.equal(v.entries['2026-11-30'],undefined);
});

test('sick and journal can coexist, and prior completed work remains visible',()=>{
  const v={...baseline,entries:{
    '2026-11-30':{title:'Gastro',body:'Resting',mood:'rough',sick:true}
  }};
  v.routines.log['2026-11-30|workout-a-0|session']='done';
  const flags=progress.day(v,'2026-11-30');
  assert.equal(flags.sick,true);
  assert.equal(flags.journal,true);
  assert.equal(flags.exercise,1);
  const stats=progress.monthStats(v,2026,10);
  assert.equal(stats.sick,1);
  assert.equal(stats.journal,1);
  assert.equal(stats.exercise,1);
});

test('date-specific workout overrides sanitize invalid values, without changing weekly plan',()=>{
  const raw=routines.initial();
  raw.workoutOverrides={
    '2026-11-26':'a','2026-11-28':'b','2026-11-30':'rest',
    '2026-11-31':'a','not-a-date':'yoga','2026-12-02':'bad'
  };
  const output=routines.normalize(raw);
  assert.equal(Object.keys(output.workoutOverrides).length,3);
  assert.equal(output.workoutOverrides['2026-11-26'],'a');
  assert.equal(output.workoutOverrides['2026-11-28'],'b');
  assert.equal(output.workoutOverrides['2026-11-31'],undefined);
  assert.equal(output.plan.strengthA,1);
  assert.equal(output.plan.strengthB,4);
});

test('sick days suppress BOTH care and workouts, but rescheduled Thu/Sat workouts remain',()=>{
  const s=state();
  s.products=[{
    id:'cream',name:'Cream',slots:['am','pm'],frequency:'daily',
    created:'2026-11-01',remind:true
  }];
  s.workoutOverrides={
    '2026-12-03':'a',
    '2026-12-05':'b',
    '2026-11-30':'rest'
  };
  const entries={
    '2026-11-29':{title:'',body:'',mood:null,sick:true},
    '2026-11-30':{title:'',body:'',mood:null,sick:true},
    '2026-12-01':{title:'',body:'',mood:null,sick:true}
  };
  const notices=notifications.build(s,new Date(2026,10,25,7,0),entries);
  for(const key of ['2026-11-29','2026-11-30','2026-12-01']){
    assert.ok(!notices.some(n=>String(n.id).startsWith(key.replaceAll('-',''))),
      'no notification on '+key);
  }
  const thursday=notices.find(n=>n.id===202612033);
  const saturday=notices.find(n=>n.id===202612053);
  assert.equal(thursday?.title,'Quiet Spaces');
  assert.equal(saturday?.title,'Quiet Spaces');
  s.settings.discreet=false;
  const named=notifications.build(s,new Date(2026,10,25,7,0),entries);
  assert.ok(named.some(n=>n.id===202612033 && n.title.includes('Strength A')));
  assert.ok(named.some(n=>n.id===202612053 && n.title.includes('Strength B')));
  const all=progress.monthStats({entries,routines:s},2026,10);
  assert.equal(all.sick,2);
  assert.equal(all.active,0);
});

test('Sick day control uses a compact accessible checkbox and line icon, not an emoji',()=>{
  const markup=get('index.html');
  const styles=get('spaces.css');
  const match=markup.match(/<label class="spaces-sick-check" for="entry-sick">([\s\S]*?)<\/label>/);
  assert.ok(match);
  const fragment=match[1];
  assert.match(fragment,/<input type="checkbox" id="entry-sick">/);
  assert.match(fragment,/<svg\b[^>]*aria-hidden="true"/);
  assert.match(fragment,/<span>Sick day<\/span>/);
  assert.doesNotMatch(fragment,/🤢|<small\b|spaces-sick-check-copy/);
  assert.match(styles,/\.spaces-sick-check\{display:inline-flex/);
});
