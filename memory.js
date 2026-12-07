'use strict';
/*
 * Quiet Spaces Memory — enduring notes and tasks, not tied to a journal date.
 * Stored inside the existing AES-GCM vault. Android reminders are local.
 * Notification text is explicitly user-editable and may appear on the lock screen.
 */
const QuietMemory = (() => {
  const $ = id => document.getElementById(id);
  const MIN_ID = 1200000000, MAX_ID = 1799999999;
  const validTime = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s||'');
  const safe = (v,max) => typeof v==='string'?v.slice(0,max):'';
  const validAt = s => typeof s==='string' && !Number.isNaN(new Date(s).getTime()) &&
    new Date(s).getFullYear()>=2000 && new Date(s).getFullYear()<=9999;
  const initial = () => ({version:1,items:[]});
  function normalize(raw){
    if(!raw || raw.version!==1 || !Array.isArray(raw.items))return initial();
    const ids=new Set(),items=[];
    for(const item of raw.items.slice(0,500)){
      if(!item || !Number.isInteger(item.id) || item.id<MIN_ID || item.id>MAX_ID ||
         ids.has(item.id) || typeof item.title!=='string' || !item.title.trim())continue;
      ids.add(item.id);
      const reminder=item.reminder&&typeof item.reminder==='object'?item.reminder:{};
      let mode=['hour','once','daily'].includes(reminder.mode)?reminder.mode:'none';
      if((mode==='hour'||mode==='once')&&!validAt(reminder.at))mode='none';
      if(mode==='daily'&&!validTime(reminder.time))mode='none';
      items.push({
        id:item.id,
        type:item.type==='note'?'note':'task',
        title:safe(item.title,160).trim(),
        details:safe(item.details,5000),
        done:item.type==='note'?false:item.done===true,
        createdAt:validAt(item.createdAt)?item.createdAt:new Date().toISOString(),
        reminder:{
          mode,
          at:mode==='hour'||mode==='once'?reminder.at:null,
          time:mode==='daily'?reminder.time:null,
          title:safe(reminder.title,100).trim(),
          message:safe(reminder.message,280).trim()
        }
      });
    }
    return {version:1,items};
  }
  let ctx=null, editingId=null, submitting=false;
  let syncQueue=Promise.resolve(),refreshTimeout=null;
  const vault = () => ctx?.getVault();
  const items = () => vault()?.memory?.items||[];
  const plugin = () => globalThis.QuietSpacesNative===true
    ? globalThis.Capacitor?.Plugins?.LocalNotifications:null;
  const nativeSupported = () => {
    const p=plugin();
    return !!(p && typeof p.schedule==='function' && typeof p.cancel==='function' &&
      typeof p.getPending==='function' && typeof p.checkPermissions==='function');
  };
  const isOwned = id => Number.isInteger(id)&&id>=MIN_ID&&id<=MAX_ID;
  const node=(tag,cls,text)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!==undefined)el.textContent=String(text);
    return el;
  };
  function nextId(){
    const max=items().reduce((v,item)=>Math.max(v,item.id),MIN_ID-1);
    if(max>=MAX_ID)throw Error('Memory reminder capacity reached.');
    return max+1;
  }
  function currentHour(){
    const d=new Date();
    return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
  }
  const dateTimeLocal = iso => {
    if(!validAt(iso))return '';
    const d=new Date(iso),pad=n=>String(n).padStart(2,'0');
    return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')+
      'T'+pad(d.getHours())+':'+pad(d.getMinutes());
  };
  function reminderLabel(reminder){
    if(reminder.mode==='daily')return 'Daily · '+reminder.time;
    if(reminder.mode==='hour'||reminder.mode==='once'){
      const date=new Date(reminder.at);
      return (date<=new Date()?'Past reminder · ':'Remind · ')+
        new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}).format(date);
    }
    return 'No notification';
  }
  function renderList(){
    if(!vault())return;
    const root=$('spaces-memory-list');
    root.replaceChildren();
    const search=$('spaces-memory-search').value.trim().toLocaleLowerCase();
    const filter=$('spaces-memory-filter').value;
    const result=items().filter(item=>{
      const matches=!search||(item.title+' '+item.details).toLocaleLowerCase().includes(search);
      return matches && (filter==='all'||filter==='tasks'&&item.type==='task'&&!item.done||
        filter==='notes'&&item.type==='note'||filter==='done'&&item.type==='task'&&item.done);
    }).sort((a,b)=>{
      const rank=x=>x.type==='task'?(x.done?2:0):1;
      return rank(a)-rank(b)||b.createdAt.localeCompare(a.createdAt);
    });
    $('spaces-memory-count').textContent=result.length+' item'+(result.length===1?'':'s');
    if(!result.length){
      root.append(node('p','spaces-muted',items().length?'No memories match this filter.':'Your Memory is empty. Add a task, a note, or anything you want to remember.'));
      return;
    }
    for(const item of result){
      const card=node('article','spaces-memory-item'+(item.done?' is-complete':''));
      const header=node('div','spaces-memory-item-head');
      const title=node('strong','spaces-memory-item-title',item.title);
      const type=node('span','spaces-memory-kind',item.type==='note'?'Note':item.done?'Completed task':'Task');
      header.append(title,type);
      card.append(header);
      if(item.details)card.append(node('p','spaces-memory-item-details',item.details));
      const footer=node('div','spaces-memory-item-footer');
      const reminder=node('span','spaces-memory-reminder-label',reminderLabel(item.reminder));
      footer.append(reminder);
      const actions=node('div','spaces-memory-item-actions');
      function action(text,operation){
        const button=node('button','spaces-memory-mini-button',text);
        button.type='button';button.dataset.memoryAction=operation;
        button.dataset.memoryId=String(item.id);actions.append(button);
      }
      if(item.type==='task')action(item.done?'Mark active':'Mark done','toggle');
      action('Edit','edit');action('Delete','delete');
      footer.append(actions);card.append(footer);root.append(card);
    }
  }
  function formVisibility(){
    const mode=$('spaces-memory-reminder').value;
    const active=mode!=='none';
    $('spaces-memory-reminder-fields').hidden=!active;
    $('spaces-memory-when').hidden=mode!=='once';
    $('spaces-memory-daily').hidden=mode!=='daily';
    $('spaces-memory-hour-hint').hidden=mode!=='hour';
  }
  function openEditor(item=null){
    if(!vault())return;
    editingId=item?.id??null;
    $('spaces-memory-editor').hidden=false;
    $('spaces-memory-editor-title').textContent=item?'Edit memory':'Add to Memory';
    $('spaces-memory-type').value=item?.type||'task';
    $('spaces-memory-title').value=item?.title||'';
    $('spaces-memory-details').value=item?.details||'';
    $('spaces-memory-reminder').value=item?.reminder.mode||'none';
    $('spaces-memory-notification-title').value=item?.reminder.title||'Quiet Spaces';
    $('spaces-memory-notification-message').value=item?.reminder.message||item?.title||'';
    $('spaces-memory-datetime').value=dateTimeLocal(item?.reminder.at);
    $('spaces-memory-daily-time').value=item?.reminder.time||currentHour();
    $('spaces-memory-editor-status').textContent='';
    formVisibility();
    $('spaces-memory-title').focus();
  }
  function closeEditor(){
    editingId=null;
    $('spaces-memory-editor').hidden=true;
    $('spaces-memory-editor-status').textContent='';
  }
  function parseForm(oldItem){
    const title=$('spaces-memory-title').value.trim().slice(0,160);
    if(!title)throw Error('Add a title so you can find this memory later.');
    const type=$('spaces-memory-type').value==='note'?'note':'task';
    const mode=$('spaces-memory-reminder').value;
    if(!['none','hour','once','daily'].includes(mode))throw Error('Choose a valid notification schedule.');
    const reminder={mode,at:null,time:null,
      title:$('spaces-memory-notification-title').value.trim().slice(0,100),
      message:$('spaces-memory-notification-message').value.trim().slice(0,280)};
    if(mode==='hour'){
      reminder.at=oldItem?.reminder.mode==='hour'&&validAt(oldItem.reminder.at)
        ?oldItem.reminder.at:new Date(Date.now()+60*60*1000).toISOString();
    }else if(mode==='once'){
      const value=$('spaces-memory-datetime').value;
      const date=new Date(value);
      if(!value||Number.isNaN(date.getTime())||date.getTime()<Date.now()+30000)
        throw Error('Choose a future date and time for the notification.');
      reminder.at=date.toISOString();
    }else if(mode==='daily'){
      const time=$('spaces-memory-daily-time').value;
      if(!validTime(time))throw Error('Choose a valid daily reminder time.');
      reminder.time=time;
    }
    return {
      id:oldItem?.id??nextId(),type,title,
      details:$('spaces-memory-details').value.slice(0,5000),
      done:type==='task'?oldItem?.done===true:false,
      createdAt:oldItem?.createdAt||new Date().toISOString(),reminder
    };
  }
  function toNotification(item,now=new Date()){
    if(!item||item.type==='task'&&item.done)return null;
    const {reminder}=item;
    if(!reminder || reminder.mode==='none')return null;
    let schedule;
    if(reminder.mode==='daily'){
      if(!validTime(reminder.time))return null;
      const [hour,minute]=reminder.time.split(':').map(Number);
      schedule={on:{hour,minute},allowWhileIdle:false};
    }else if(reminder.mode==='hour'||reminder.mode==='once'){
      const date=new Date(reminder.at);
      if(!validAt(reminder.at)||date<=now)return null;
      schedule={at:date,allowWhileIdle:false};
    }else return null;
    return {
      id:item.id,title:reminder.title||'Quiet Spaces',
      body:reminder.message||item.title,
      schedule,isExactNotification:false,autoCancel:true,
      extra:{quietMemory:true}
    };
  }
  function build(list,now=new Date()){
    return (Array.isArray(list)?list:[]).map(item=>toNotification(item,now)).filter(Boolean);
  }
  function status(message){
    const el=$('spaces-memory-notification-status');
    if(el)el.textContent=message;
  }
  async function reconcile(){
    if(!nativeSupported()||!vault())return;
    const p=plugin(),pending=await p.getPending();
    const old=(pending.notifications||[]).filter(x=>isOwned(x.id)).map(x=>({id:x.id}));
    if(old.length)await p.cancel({notifications:old});
    const scheduled=build(items());
    if(!scheduled.length){status('No active Memory notifications scheduled.');return;}
    const permissions=await p.checkPermissions();
    if(permissions.display!=='granted'){
      status('Your Memory is saved, but Android notification permission is off. Edit a reminder to request access.');
      return;
    }
    // We reuse stable item IDs; routine reminders use a separate ID range.
    // Android can limit pending notification count on some devices.
    if(scheduled.length>150){
      status('Too many active notifications. Reduce Memory reminders to 150 or fewer.');
      return;
    }
    await p.schedule({notifications:scheduled});
    status(scheduled.length+' Memory notification'+(scheduled.length===1?'':'s')+' scheduled on this device.');
  }
  function refresh(){
    if(!nativeSupported()||!vault())return Promise.resolve();
    syncQueue=syncQueue.catch(()=>{}).then(reconcile);
    return syncQueue.catch(error=>{
      status('Could not schedule Memory notifications: '+String(error?.message||error).slice(0,120));
      throw error;
    });
  }
  function refreshSoon(){
    if(!nativeSupported()||!vault())return;
    clearTimeout(refreshTimeout);
    refreshTimeout=setTimeout(()=>refresh().catch(()=>{}),400);
  }
  async function saveEditor(event){
    event.preventDefault();
    if(!vault()||submitting)return;
    const prev=items().find(item=>item.id===editingId);
    let next;
    try{next=parseForm(prev);}catch(error){
      $('spaces-memory-editor-status').textContent=error.message;return;
    }
    // Request Android permission only after this user-initiated save, never on app startup.
    let permissionWarning='';
    if(next.reminder.mode!=='none'){
      if(nativeSupported()){
        try{
          const p=plugin();
          let permissions=await p.checkPermissions();
          if(permissions.display!=='granted'&&typeof p.requestPermissions==='function')
            permissions=await p.requestPermissions();
          if(permissions.display!=='granted')
            permissionWarning=' Notification is saved but Android permission is disabled.';
        }catch(error){permissionWarning=' Android notification permission could not be checked.';}
      }else permissionWarning=' Notifications require the Android app.';
    }
    submitting=true;
    const originals=items();
    const updated=prev?originals.map(x=>x.id===prev.id?next:x):[next,...originals];
    vault().memory.items=updated;
    try{
      await ctx.save();
      closeEditor();renderList();
      try{await refresh();}catch(error){permissionWarning+=' Check notification permissions.';}
      ctx.toast((prev?'Memory updated.':'Added to Memory.')+permissionWarning);
    }catch(error){
      vault().memory.items=originals;renderList();
      $('spaces-memory-editor-status').textContent='Could not save. Your existing memories are unchanged.';
    }finally{submitting=false;}
  }
  async function changeItem(id,action){
    const old=items().find(x=>x.id===id);
    if(!old||!vault()||submitting)return;
    if(action==='edit'){openEditor(old);return;}
    if(action==='delete'&&!confirm('Delete "'+old.title+'"? This removes the saved Memory item and cancels its reminder.'))return;
    const originals=items();
    const updated=action==='delete'?originals.filter(x=>x.id!==id)
      :originals.map(x=>x.id===id?{...x,done:!x.done}:x);
    submitting=true;vault().memory.items=updated;
    try{
      await ctx.save();renderList();
      await refresh().catch(()=>{});
      ctx.toast(action==='delete'?'Memory deleted.':'Task updated.');
    }catch(error){
      vault().memory.items=originals;renderList();
      ctx.toast('Could not save this change. No memories were removed.');
    }finally{submitting=false;}
  }
  function bind(options){
    ctx=options;
    $('spaces-memory-add').addEventListener('click',()=>openEditor());
    $('spaces-memory-editor-cancel').addEventListener('click',closeEditor);
    $('spaces-memory-reminder').addEventListener('change',formVisibility);
    $('spaces-memory-form').addEventListener('submit',event=>{saveEditor(event).catch(()=>{});});
    $('spaces-memory-search').addEventListener('input',renderList);
    $('spaces-memory-filter').addEventListener('change',renderList);
    $('spaces-memory-list').addEventListener('click',event=>{
      const b=event.target.closest('button[data-memory-action]');
      if(!b)return;
      changeItem(Number(b.dataset.memoryId),b.dataset.memoryAction).catch(()=>{});
    });
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden&&vault())refreshSoon();
    });
  }
  function unlocked(){
    closeEditor();renderList();
    if(nativeSupported())refreshSoon();
    else status('Memory works offline. Scheduled phone notifications are available in the Android app.');
  }
  function render(){
    if(!vault())return;
    renderList();
  }
  return Object.freeze({initial,normalize,bind,unlocked,render,build,toNotification,refresh,refreshSoon});
})();
