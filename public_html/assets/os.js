import { mountFocusAudio } from './focus-audio.js?v=issue19-2';
import { remainingSeconds, nextMode, sessionsDone } from './timer.mjs?v=tomato-1';
import { withDefaults, visibleTags, nextColor, saveTag, removeTag, sessionRecord, PALETTE } from './focus-tags.js?v=pet-3';
import { mountHeatmap } from './focus-heatmap-view.js?v=fold-1';
import { ask, closeAsk } from './ask.js?v=ask-1';
import { headStart, headStartMax, minutesDone } from './focus-backfill.js?v=stop-1';
import { mountDashboard, refreshDashboard } from './dashboard.js?v=clock-1';
import { mountMobileNavigation } from './mobile-nav.js?v=activity-1';
import { mountDueAlerts } from './due-alerts.js?v=clock-1';
import { primeTimerAlert, playChime, notifyTimerEnd } from './timer-alert.js?v=alert-1';
import { mountPet } from './pet.js?v=pet-5';
import { mountShortcuts } from './shortcut-runtime.js?v=shortcuts-2';
await window.appStorageReady;
const {t,number,digits}=window.lifeOsI18n;
mountDashboard();
const $=id=>document.getElementById(id);
document.querySelector('nav a[href="#goals"]')?.insertAdjacentHTML('beforebegin','<a href="#calendar"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 11h18"/></svg><span class="nav-label">'+t('Calendar')+'</span></a>');
addEventListener('message',event=>{
  if(event.origin===location.origin&&event.source===$('calendar').contentWindow&&event.data?.type==='calendar-open-payment'){
    const {occurrenceId,dueDate}=event.data;
    if(typeof occurrenceId!=='string'||typeof dueDate!=='string')return;
    const frame=$('finance'),url=new URL(frame.dataset.src,location.href);
    url.searchParams.set('payment',occurrenceId);url.searchParams.set('due',dueDate);
    frame.src=url.href;location.hash='#finance';return;
  }
  if(event.origin!==location.origin||event.source!==document.getElementById('calendar').contentWindow||event.data?.type!=='calendar-open-card')return;
  const {boardId,cardId}=event.data;
  if(typeof boardId!=='string'||typeof cardId!=='string')return;
  const frame=document.getElementById('kanban');
  const url=new URL(frame.dataset.src,location.href);
  url.searchParams.set('board',boardId);url.searchParams.set('card',cardId);
  frame.src=url.href;location.hash='#kanban';
});
document.querySelector('nav a[href="#notes"]')?.insertAdjacentHTML('beforebegin','<a href="#notepad"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16v16H4z"/><path d="M8 2v4m8-4v4M8 10h8m-8 4h8"/></svg><span class="nav-label">'+t('Notepad')+'</span></a>');
document.querySelector('nav a[href="#settings"]')?.insertAdjacentHTML('beforebegin','<a href="#activity"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg><span class="nav-label">'+t('Activity')+'</span></a>');
document.querySelector('nav a[href="#focus"]')?.insertAdjacentHTML('beforebegin','<a href="#growth"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21V11M12 16C3 16 3 6 3 6s9 0 9 10Zm0-5C12 3 21 3 21 3s0 8-9 8Z"/></svg><span class="nav-label">'+t('Growth')+'</span></a>');
addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==$('growth').contentWindow||event.data?.type!=='growth-open')return;
  const {page,goalId,boardId,cardId}=event.data;
  if(!['goals','kanban','habittify','finance'].includes(page))return;
  const frame=$(page),url=new URL(frame.dataset.src,location.href);
  if(page==='goals'&&typeof goalId==='string')url.searchParams.set('goal',goalId);
  if(page==='kanban'){if(typeof boardId==='string')url.searchParams.set('board',boardId);if(typeof cardId==='string')url.searchParams.set('card',cardId);}
  frame.src=url.href;location.hash='#'+page;
});
// Keep planning together in the menu: Growth, then Goals, then Habittify.
{const growthLink=document.querySelector('nav a[href="#growth"]'),goalsLink=document.querySelector('nav a[href="#goals"]'),habitsLink=document.querySelector('nav a[href="#habittify"]');if(growthLink&&goalsLink&&habitsLink){growthLink.after(goalsLink);goalsLink.after(habitsLink);}}
mountMobileNavigation();
// Open a due item in its app, reusing the deep links the Calendar and Growth send.
function openDueItem(open){
  const frame=$(open?.page);if(!frame||!['kanban','goals','finance'].includes(open.page))return;
  const url=new URL(frame.dataset.src,location.href);
  if(open.page==='kanban'){url.searchParams.set('board',open.boardId);url.searchParams.set('card',open.cardId);}
  if(open.page==='goals')url.searchParams.set('goal',open.goalId);
  if(open.page==='finance'){url.searchParams.set('payment',open.occurrenceId);url.searchParams.set('due',open.dueDate);}
  frame.src=url.href;location.hash='#'+open.page;
}
mountDueAlerts({esc:globalThis.lifeOsHtml.escapeHtml,openItem:openDueItem});
// Several people can share one device, so always show whose workspace is open.
fetch('/credentials.php',{headers:{Accept:'application/json'},cache:'no-store',redirect:'error'}).then(response=>response.ok?response.json():null).then(account=>{
  if(typeof account?.username!=='string')return;
  const chip=document.createElement('a');
  chip.href='#settings';chip.className='account-chip';
  chip.textContent=Array.from(account.username).slice(0,2).join('').toUpperCase();
  chip.title=t(account.role==='admin'?'Signed in as {name} (administrator)':'Signed in as {name}',{name:account.username});
  chip.setAttribute('aria-label',t('Account settings for {name}',{name:account.username}));
  $('theme').before(chip);
}).catch(()=>{});
// Icons-only rail: tooltips name each link, and a footer button flips auto-collapse.
document.querySelectorAll('.os-nav nav a').forEach(a=>{const label=a.querySelector('.nav-label')?.textContent.trim();if(label)a.title=label});
{
  const pin=document.createElement('button');
  pin.type='button';pin.id='navPin';pin.setAttribute('aria-label',t('Auto-collapse sidebar'));pin.title=t('Auto-collapse sidebar');
  pin.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>';
  const showPin=()=>pin.setAttribute('aria-pressed',String(window.lifeOsNav.load().collapse));
  pin.onclick=()=>{const prefs=window.lifeOsNav.load();window.lifeOsNav.save({...prefs,collapse:!prefs.collapse}).catch(()=>{});showPin()};
  $('theme').after(pin);showPin();
  addEventListener('app-storage-change',showPin);
}
let data;try{data=JSON.parse(appStorage.getItem('edi_focus_v1'))}catch{}
data=withDefaults(data);
let storageFailed=false;
let heat=null; // the history heat map, mounted once the page helpers below exist
let pet=null; // the cat or dog on the timer card, mounted with it
let focusModeTimer=0;
let focusPeek=false; // the person asked to see everything while the timer keeps running
let focusAudio=null;
// Adopt focus state saved by another tab or device so the timer and Overview agree.
addEventListener('app-storage-change',()=>{const raw=appStorage.getItem('edi_focus_v1');if(!raw||raw===JSON.stringify(data))return;let next;try{next=JSON.parse(raw)}catch{return}if(!next||typeof next!=='object')return;data=withDefaults(next);for(const mode of ['focus','short','long'])$(mode+'Length').value=data.lengths[mode];$('autoBreak').checked=!!data.autoBreak;$('sessionCount').value=data.sessions;focusAudio?.sync(data.soundtrack);renderTags();render()});
function save(){try{appStorage.setItem('edi_focus_v1',JSON.stringify(data))}catch{if(!storageFailed){storageFailed=true;$('status').textContent=t('Unable to save focus data to the server.')}}}
const day=(time=Date.now())=>window.lifeOsDayKey(time); // the operator's timezone, as the server counts days
function applyTheme(theme){document.documentElement.dataset.theme=theme;try{for(const key of ['edi_os_theme','edifinance_theme','habittify_theme','edi_kanban_theme','edi_goals_theme','edi_notes_theme'])appStorage.setItem(key,theme)}catch{}for(const id of ['growth','finance','habittify','todo','kanban','calendar','goals','notes','notepad','activity','settings']){const doc=$(id).contentDocument;if(doc)doc.documentElement.dataset.theme=theme}const sunIcon=document.querySelector('.sun-icon'),moonIcon=document.querySelector('.moon-icon');if(sunIcon&&moonIcon){sunIcon.style.display=theme==='dark'?'none':'block';moonIcon.style.display=theme==='dark'?'block':'none'}}
let theme='dark';try{theme=appStorage.getItem('edi_os_theme')||appStorage.getItem('edifinance_theme')||theme}catch{}applyTheme(theme);
$('theme').onclick=()=>applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');
for(const id of ['growth','finance','habittify','todo','kanban','calendar','goals','notes','notepad','activity','settings'])$(id).addEventListener('load',()=>{const root=$(id).contentDocument.documentElement;root.dataset.theme=document.documentElement.dataset.theme;new MutationObserver(()=>{if(root.dataset.theme!==document.documentElement.dataset.theme)applyTheme(root.dataset.theme)}).observe(root,{attributes:true,attributeFilter:['data-theme']})});
let currentTab='dashboard';
let pageTitle=document.title; // the open tab's name; while a timer runs the browser tab shows the countdown instead
function route(){const id=['dashboard','growth','focus','finance','habittify','todo','kanban','calendar','goals','notes','notepad','activity','settings'].includes(location.hash.slice(1))?location.hash.slice(1):'dashboard';for(const key of ['dashboard','growth','focus','finance','habittify','todo','kanban','calendar','goals','notes','notepad','activity','settings']){$(key).hidden=key!==id;if(key===id&&$(key).dataset.src&&!$(key).getAttribute('src'))$(key).src=$(key).dataset.src}currentTab=id;document.querySelectorAll('nav a').forEach(a=>a.setAttribute('aria-current',a.hash==='#'+id?'page':'false'));pageTitle=t('Bindu Planner')+' · '+t(id==='dashboard'?'Overview':id[0].toUpperCase()+id.slice(1));document.title=pageTitle;if(id==='dashboard'){appStorage.sync();refreshDashboard()}if(id==='goals')$('goals').contentWindow?.postMessage({type:'goals-refresh'},location.origin);if(id==='finance')$('finance').contentWindow?.postMessage({type:'finance-refresh'},location.origin);if(id==='growth')$('growth').contentWindow?.postMessage({type:'growth-refresh'},location.origin);if(id==='calendar')$('calendar').contentWindow?.postMessage({type:'calendar-refresh'},location.origin);if(id==='activity')$('activity').contentWindow?.postMessage({type:'activity-refresh'},location.origin);syncFocusMode()}
addEventListener('hashchange',route);route();
// ── Focus mode: while a timer runs on the Focus tab, only the timer and the scene stay on screen.
// html[data-focus-mode] goes '' → 'fading' (the rest fades out) → 'on' (it is removed and the timer centres)
// → 'returning' (it fades back in) → ''. Pausing, finishing, or leaving the tab brings everything back.
function reducedMotion(){return matchMedia('(prefers-reduced-motion: reduce)').matches}
// Morph the clock tile and its buttons from the shape and place they had to the ones the change gives them.
// Real sizes are animated, not scale, so digits and corners stay crisp; margins make up the difference in size,
// so nothing around them moves meanwhile.
let focusMorphs=[];
function focusFlip(change){
  const boxes=[document.querySelector('.clock-face'),$('start'),$('reset')],inner=[[$('clock'),'fontSize'],...[...document.querySelectorAll('.clock-stroke path')].map(path=>[path,'strokeWidth'])];
  const measure=()=>({boxes:boxes.map(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,radius:s.borderTopLeftRadius,bg:s.backgroundColor,m:['Top','Right','Bottom','Left'].map(side=>parseFloat(s['margin'+side])||0)}}),inner:inner.map(([el,prop])=>getComputedStyle(el)[prop])});
  const cat=document.querySelector('.desk-cat'),visible=!$('focus').hidden&&!reducedMotion(),before=visible?measure():null,catBefore=cat.getBoundingClientRect();
  focusMorphs.forEach(morph=>morph.cancel());focusMorphs=[];
  change();
  if(!before)return;
  const catAfter=cat.getBoundingClientRect(),after=measure(),timing={duration:650,easing:'cubic-bezier(.5,0,.1,1)'};
  const frame=(at,to,from)=>{const dw=(to.w-at.w)/2,dh=(to.h-at.h)/2,[top,right,bottom,left]=to.m;return{boxSizing:'border-box',maxWidth:'none',minWidth:'0px',minHeight:'0px',width:at.w+'px',height:at.h+'px',margin:`${top+dh}px ${right+dw}px ${bottom+dh}px ${left+dw}px`,borderRadius:at.radius,backgroundColor:at.bg,translate:from?`${at.x-to.x}px ${at.y-to.y}px`:'0px 0px'}};
  boxes.forEach((el,i)=>focusMorphs.push(el.animate([frame(before.boxes[i],after.boxes[i],true),frame(after.boxes[i],after.boxes[i],false)],timing)));
  focusMorphs.push(cat.animate([{transformOrigin:'0 0',transform:`translate(${catBefore.x-catAfter.x}px,${catBefore.y-catAfter.y}px) scale(${catBefore.height/catAfter.height})`},{transformOrigin:'0 0',transform:'none'}],timing));
  inner.forEach(([el,prop],i)=>focusMorphs.push(el.animate([{[prop]:before.inner[i]},{[prop]:after.inner[i]}],timing)));
}
function syncFocusMode(){
  pet?.update(!!data.deadline&&data.mode==='focus',currentTab==='focus');
  const root=document.documentElement,mode=root.dataset.focusMode||'',running=!!data.deadline&&currentTab==='focus';
  // Showing everything lasts until the timer stops or the Focus tab is left; coming back hides it all again.
  if(!running)focusPeek=false;
  if(focusPeek)root.dataset.focusPeek='';else delete root.dataset.focusPeek;
  const want=running&&!focusPeek;
  if(want&&(mode===''||mode==='returning')){
    clearTimeout(focusModeTimer);root.dataset.focusMode='fading';
    focusModeTimer=setTimeout(()=>{if(root.dataset.focusMode==='fading')focusFlip(()=>{root.dataset.focusMode='on'})},reducedMotion()?0:300);
  }else if(!want&&(mode==='fading'||mode==='on')){
    clearTimeout(focusModeTimer);focusFlip(()=>{root.dataset.focusMode='returning'});
    focusModeTimer=setTimeout(()=>{if(root.dataset.focusMode==='returning')delete root.dataset.focusMode},450);
  }
}
// Way out of focus mode without pausing: a pill hidden in the top corner that appears on hover or keyboard focus,
// and, while everything is shown, a "Back to focus" button beside Pause.
{
  const peek=document.createElement('button');
  peek.type='button';peek.id='focusPeek';peek.className='focus-peek';peek.textContent=t('Show everything');
  peek.onclick=()=>{focusPeek=true;syncFocusMode();$('start').focus()};
  document.body.append(peek);
  const back=document.createElement('button');
  back.type='button';back.id='focusReturn';back.textContent=t('Back to focus');
  back.onclick=()=>{focusPeek=false;syncFocusMode()};
  $('reset').after(back);
}
// Show a pop-up below its anchor, or above it when it would run off the bottom of the window.
function openPopup(form){
  form.hidden=false;form.removeAttribute('data-up');
  const box=form.getBoundingClientRect(),anchor=form.offsetParent.getBoundingClientRect();
  const ceiling=innerWidth<=900||document.documentElement.dataset.navPos==='top'?72:8; // clear of the top bar
  if(box.bottom>innerHeight-8&&anchor.top-10-form.offsetHeight>=ceiling)form.setAttribute('data-up','');
  else form.scrollIntoView({block:'nearest'});
}
// Digits typed on the Focus tab ("45") preview here until Enter or a short pause applies them.
let typed='',typedTimer=0;
// One tomato per focus session before the long break: filled when done, an outline when still to do.
let cycleShown='';
function renderCycle(){
  const total=data.sessions,done=sessionsDone(data.mode,data.round,total);
  if(cycleShown===done+'/'+total)return;cycleShown=done+'/'+total;
  $('cycle').innerHTML=Array.from({length:total},(_,i)=>`<svg class="tomato" ${i<done?'data-done':''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="ic-fruit" d="M12 7.4c-5 0-8.6 3-8.6 7.1s3.6 6.6 8.6 6.6 8.6-2.5 8.6-6.6S17 7.4 12 7.4Z"/><path class="ic-leaf" d="M12 7.4 7.6 6.4 6.2 8.8M12 7.4l4.4-1 1.4 2.4M12 7.4 10 4.8M12 7.4l2-2.6"/><path d="M12 7.4V3.6"/></svg>`).join('');
  const label=t('{done} of {total} sessions done before a long break',{done:number(done),total:number(total)});
  $('cycle').setAttribute('aria-label',label);$('cycle').title=label;
}
// Every digit gets a box of the same width, so the clock does not shift as it counts ("1" is narrow in this font).
function drawDigits(text){
  const clock=$('clock');if(clock.childElementCount&&clock.textContent===text)return;
  clock.replaceChildren(...[...text].map(char=>{const box=document.createElement('span');box.textContent=char;if(char!==':')box.className='digit';return box}));
}
function render(){const seconds=remainingSeconds(data,Date.now());const label=typed?typed.padStart(2,'0')+':00':String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');drawDigits(digits(label));const face=document.querySelector('.clock-face'),total=data.lengths[data.mode]*60,done=typed?0:Math.min(1,Math.max(0,1-seconds/total));face.style.setProperty('--progress',done.toFixed(4));face.dataset.mode=data.mode;face.toggleAttribute('data-started',done>0);$('navTimer').textContent=data.deadline?digits(label):'';const title=data.deadline?`${digits(label)} · ${t(data.mode==='focus'?'Focus':'Break')}`:pageTitle;if(document.title!==title)document.title=title;$('startLabel').textContent=t(data.deadline?'Pause':data.mode==='focus'?'Start focus':'Start break');if(data.deadline)$('clockEnd').textContent=window.lifeOsI18n.date(data.deadline,{hour:'numeric',minute:'2-digit'},[]);$('clockTag').textContent=data.mode==='focus'?data.tags.find(tag=>tag.id===data.activeTag)?.name||t('Focus'):data.mode==='short'?t('Short break'):t('Long break');face.toggleAttribute('data-long',label.length>5);renderCycle();document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===data.mode)));heat?.update();syncFocusMode()}
// The progress stroke follows the inside edge of the clock tile, clockwise, with a gap at the top centre. It is
// drawn from the tile's real size and corner radius, so the corners stay round at any size.
function drawClockStroke(){
  const face=document.querySelector('.clock-face'),w=face.clientWidth,h=face.clientHeight;if(!w||!h)return;
  const style=getComputedStyle(face),i=parseFloat(getComputedStyle(face.querySelector('.stroke-track')).strokeWidth)/2+w*.015;
  const r=Math.max(0,parseFloat(style.borderTopLeftRadius)-parseFloat(style.borderTopWidth)-i),gap=w*.17,arc=`A${r} ${r} 0 0 1 `;
  const d=`M${w/2+gap} ${i}H${w-i-r}${arc}${w-i} ${i+r}V${h-i-r}${arc}${w-i-r} ${h-i}H${i+r}${arc}${i} ${h-i-r}V${i+r}${arc}${i+r} ${i}H${w/2-gap}`;
  face.querySelectorAll('.clock-stroke path').forEach(path=>path.setAttribute('d',d));
}
new ResizeObserver(drawClockStroke).observe(document.querySelector('.clock-face'));
function setMode(mode){data.mode=mode;data.deadline=null;data.remaining=data.lengths[mode]*60;save();render()}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=async()=>{if(inProgress()&&!await ask(t('Switch intervals and discard progress on this interval?'),t('Switch')))return;const gaveUp=data.mode==='focus'&&inProgress();setMode(b.dataset.mode);if(gaveUp)pet?.puzzled()});
$('start').onclick=async()=>{if(typed&&!await applyTyped())return;if(data.deadline){data.remaining=remainingSeconds(data,Date.now());data.deadline=null}else{data.deadline=Date.now()+data.remaining*1000;primeTimerAlert()}save();render()};
// Stopping a Pomodoro after a minute or more offers to log the minutes done; before that there is nothing to save.
function closeStopForm(){$('stopForm').hidden=true}
$('reset').onclick=()=>{
  if(!$('stopForm').hidden)return closeStopForm();
  const minutes=minutesDone(data,Date.now());
  if(!inProgress())return setMode(data.mode);
  const savable=minutes>=1;
  $('stopTitle').textContent=data.mode==='focus'?t('Stop this session?'):t('Stop this break?');
  $('stopNote').hidden=data.mode!=='focus';
  $('stopSave').hidden=!savable;$('stopSave').textContent=t('Save {minutes} min',{minutes:number(minutes)});
  $('stopDiscard').textContent=savable?t('Discard'):t('Stop');
  openPopup($('stopForm'));$(savable?'stopSave':'stopCancel').focus();
};
$('stopForm').addEventListener('submit',e=>{
  e.preventDefault();closeStopForm();
  const now=Date.now(),minutes=minutesDone(data,now);if(minutes<1)return;
  data.history.push(sessionRecord(data,day(now),now,minutes,true));setMode('focus');pet?.puzzled();
  $('status').textContent=t('Saved {minutes} min of focus.',{minutes:number(minutes)});
});
$('stopDiscard').onclick=()=>{closeStopForm();const gaveUp=data.mode==='focus';setMode(data.mode);if(gaveUp)pet?.puzzled()};
$('stopCancel').onclick=closeStopForm;
$('stopForm').addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();closeStopForm()}});
document.addEventListener('pointerdown',e=>{if(!$('stopForm').hidden&&!e.target.closest('#stopForm,#reset'))closeStopForm()});
// Only Pomodoro intervals count as focus time, logged on the day they ended (even if the tab was closed then).
function tick(){if(data.deadline&&remainingSeconds(data,Date.now())===0){const finished=data.mode,endedAt=data.deadline,minutes=data.lengths.focus;if(finished==='focus'){data.round++;data.history.push(sessionRecord(data,day(data.deadline),data.deadline))}closeStopForm();closeAsk();const next=nextMode(finished,data.round,data.sessions);setMode(next);
// Breaks can start by themselves, but not for a session that ended while the app was closed.
if(finished==='focus'&&data.autoBreak&&Date.now()-endedAt<120000){data.deadline=Date.now()+data.remaining*1000;save()}
$('status').textContent=finished==='focus'?t('Session complete: {minutes} min added to today. Time for a break.', {minutes:window.lifeOsI18n.number(minutes)}):data.history.some(h=>h.day===day())?t('Break complete. Ready for another session?'):t('Break complete. Breaks don’t count as focus time; start a Pomodoro to log minutes.');
// Only alert for an interval that just ended, not one that expired while the app was closed.
if(Date.now()-endedAt<120000){playChime();notifyTimerEnd('Bindu Planner',$('status').textContent)}}render()}
setInterval(tick,500);document.addEventListener('visibilitychange',tick);tick();
// ── Focus tags: pick what this session is for. Click a pill to select it (click again to clear),
// double-click, long-press or press F2 to edit it, and + to add one.
const esc=value=>lifeOsHtml.escapeHtml(value);
let tagEditing=null,tagColor=PALETTE[0];
function renderTags(){
  $('tags').innerHTML=visibleTags(data).map(tag=>`<button type="button" class="tag-pill" data-tag="${esc(tag.id)}" style="--tag:${esc(tag.color)}" aria-pressed="${tag.id===data.activeTag}" title="${t('Click to select · double-click to edit')}"><i class="tag-dot" aria-hidden="true"></i>${esc(tag.name)}</button>`).join('')+`<button type="button" class="tag-pill tag-add" aria-label="${t('Add a tag')}" title="${t('Add a tag')}">+</button>`;
}
// Default swatches are fixed; the custom one is a native colour input. Update state in place so the
// open system picker is never rebuilt while the user drags inside it.
function renderTagColors(){
  $('tagPalette').innerHTML=PALETTE.map(c=>`<button type="button" class="tag-swatch" data-color="${c}" style="--tag:${c}" role="radio" aria-checked="false" aria-label="${c}"></button>`).join('');
}
function syncTagColor(){
  const custom=!PALETTE.includes(tagColor);
  document.querySelectorAll('#tagPalette .tag-swatch').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.color===tagColor)));
  const swatch=$('tagCustom').parentElement;swatch.style.setProperty('--tag',tagColor);swatch.toggleAttribute('data-active',custom);
  $('tagCustom').value=tagColor;
}
function openTagForm(id){
  const tag=id&&data.tags.find(t=>t.id===id&&!t.archived);
  tagEditing=tag?tag.id:null;
  tagColor=tag?tag.color:nextColor(data);
  $('tagName').value=tag?tag.name:'';$('tagName').setCustomValidity('');
  $('tagSave').textContent=tag?t('Save'):t('Add');$('tagDelete').hidden=!tag;
  syncTagColor();openPopup($('tagForm'));$('tagName').focus();$('tagName').select();
}
function closeTagForm(){$('tagForm').hidden=true;tagEditing=null}
let tagLongPress=null,tagSuppressClick=false;
$('tags').addEventListener('click',e=>{
  const pill=e.target.closest('.tag-pill');if(!pill)return;
  if(tagSuppressClick){tagSuppressClick=false;return}
  if(pill.classList.contains('tag-add'))return $('tagForm').hidden||tagEditing?openTagForm(null):closeTagForm();
  if(e.detail>1)return; // second click of a double-click: let dblclick open the editor
  data.activeTag=data.activeTag===pill.dataset.tag?null:pill.dataset.tag;
  save();renderTags();
});
$('tags').addEventListener('dblclick',e=>{const pill=e.target.closest('.tag-pill[data-tag]');if(pill)openTagForm(pill.dataset.tag)});
$('tags').addEventListener('contextmenu',e=>{const pill=e.target.closest('.tag-pill[data-tag]');if(pill){e.preventDefault();openTagForm(pill.dataset.tag)}});
$('tags').addEventListener('keydown',e=>{const pill=e.target.closest('.tag-pill[data-tag]');if(pill&&e.key==='F2'){e.preventDefault();openTagForm(pill.dataset.tag)}});
$('tags').addEventListener('pointerdown',e=>{
  const pill=e.target.closest('.tag-pill[data-tag]');if(!pill||e.pointerType!=='touch')return;
  tagLongPress=setTimeout(()=>{tagLongPress=null;tagSuppressClick=true;openTagForm(pill.dataset.tag)},550);
});
for(const type of ['pointerup','pointercancel','pointermove','pointerleave'])$('tags').addEventListener(type,()=>{clearTimeout(tagLongPress);tagLongPress=null});
$('tagPalette').addEventListener('click',e=>{const swatch=e.target.closest('.tag-swatch');if(!swatch)return;tagColor=swatch.dataset.color;syncTagColor();$('tagName').focus()});
$('tagCustom').addEventListener('input',()=>{tagColor=$('tagCustom').value;syncTagColor()});
// The popover closes when you click anywhere else, like any other menu.
document.addEventListener('pointerdown',e=>{if(!$('tagForm').hidden&&!e.target.closest('#tagForm,.tag-add'))closeTagForm()});
$('tagName').addEventListener('input',()=>$('tagName').setCustomValidity(''));
$('tagForm').addEventListener('submit',e=>{
  e.preventDefault();
  const before=data.tags.length,name=$('tagName').value;
  const error=saveTag(data,{id:tagEditing,name,color:tagColor});
  if(error){$('tagName').setCustomValidity(t(error));$('tagName').reportValidity();return}
  if(!tagEditing&&data.tags.length>before)data.activeTag=data.tags[data.tags.length-1].id; // a tag you just made is the one you want
  save();renderTags();closeTagForm();
});
$('tagDelete').onclick=()=>{if(tagEditing){removeTag(data,tagEditing);save();renderTags()}closeTagForm()};
$('tagCancel').onclick=closeTagForm;
$('tagForm').addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();closeTagForm()}});
renderTagColors();renderTags();
pet=mountPet({root:$('pet'),getHistory:()=>data.history,today:()=>day(),i18n:window.lifeOsI18n,say:text=>{$('status').textContent=text},startFocus:async()=>{if(data.mode!=='focus'){if(inProgress()&&!await ask(t('Switch intervals and discard progress on this interval?'),t('Switch')))return;setMode('focus')}if(!data.deadline)$('start').click()}});syncFocusMode();
heat=mountHeatmap({root:$('fh'),getData:()=>data,today:()=>day(),i18n:window.lifeOsI18n,save});
// Head start: tap the clock to count minutes you were already focusing before the timer started.
// It takes them off this Pomodoro (and starts it if it was not running); the full length is still logged.
function closeHeadForm(){$('headForm').hidden=true}
$('clockBtn').onclick=()=>{
  if(!$('headForm').hidden)return closeHeadForm();
  if(data.mode!=='focus'){$('status').textContent=t('A head start only works on a Pomodoro session.');return}
  clearTyped();
  const max=headStartMax(data,Date.now());
  if(max<1){$('status').textContent=t('This session is almost done.');return}
  $('headMin').max=max;$('headMin').value=Math.min(10,max);$('headMin').setCustomValidity('');
  openPopup($('headForm'));$('headMin').focus();$('headMin').select();
};
$('headMin').addEventListener('input',()=>$('headMin').setCustomValidity(''));
$('headForm').addEventListener('submit',e=>{
  e.preventDefault();
  const minutes=Number($('headMin').value),result=headStart(data,minutes,Date.now());
  if(result){$('headMin').setCustomValidity(t(result.error,Object.fromEntries(Object.entries(result.vars).map(([k,v])=>[k,number(v)]))));$('headMin').reportValidity();return}
  closeHeadForm();
  if(data.deadline){save();render()}else $('start').click();
  $('status').textContent=t('Counted {minutes} min you already focused.',{minutes:number(minutes)});
});
$('headCancel').onclick=closeHeadForm;
$('headForm').addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();closeHeadForm()}});
document.addEventListener('pointerdown',e=>{if(!$('headForm').hidden&&!e.target.closest('#headForm,#clockBtn'))closeHeadForm()});
for(const mode of ['focus','short','long'])$(mode+'Length').value=data.lengths[mode];
$('autoBreak').checked=!!data.autoBreak;$('sessionCount').value=data.sessions;
$('autoBreak').onchange=()=>{data.autoBreak=$('autoBreak').checked;save()};
$('saveSettings').onclick=async()=>{const next={};for(const mode of ['focus','short','long']){const input=$(mode+'Length');if(!input.reportValidity())return;next[mode]=Number(input.value)}if(!$('sessionCount').reportValidity())return;const sessions=Number($('sessionCount').value),timesChanged=['focus','short','long'].some(mode=>next[mode]!==data.lengths[mode]);if(timesChanged&&inProgress()&&!await ask(t('Save durations and reset this interval?'),t('Save')))return;
// A smaller set keeps the sessions already done, leaving at least one to go. Changing only the count leaves the timer alone.
if(sessions!==data.sessions){const done=sessionsDone(data.mode,data.round,data.sessions);data.round=done===data.sessions?sessions:Math.min(done,sessions-1);data.sessions=sessions}
if(timesChanged){data.lengths=next;setMode(data.mode)}else{save();render()}closeSettings();$('status').textContent=t('Timer settings saved.')};
// Timer settings open from the round button next to reset, like the other small pop-ups.
function closeSettings(){$('settingsForm').hidden=true;$('timerSettings').setAttribute('aria-expanded','false')}
$('timerSettings').onclick=()=>{
  if(!$('settingsForm').hidden)return closeSettings();
  closeStopForm();openPopup($('settingsForm'));$('timerSettings').setAttribute('aria-expanded','true');$('focusLength').focus({preventScroll:true});
};
$('settingsForm').addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();closeSettings();$('timerSettings').focus()}});
document.addEventListener('pointerdown',e=>{if(!$('settingsForm').hidden&&!e.target.closest('#settingsForm,#timerSettings,.ask-form'))closeSettings()});
focusAudio=mountFocusAudio(data.soundtrack,settings=>{data.soundtrack=settings;save();});
// Keyboard control of the timer. Digits pick a length (45 = 45 minutes) and Enter starts it.
const maxMinutes=()=>({focus:180,short:60,long:90})[data.mode];
const inProgress=()=>data.deadline||data.remaining!==data.lengths[data.mode]*60;
function clearTyped(message){typed='';clearTimeout(typedTimer);if(message)$('status').textContent=message;render()}
// Returns false when the length was not applied (so Enter should not start the timer).
async function applyTyped(){
  if(!typed)return true;
  if(data.deadline){clearTyped();return false}
  const minutes=Number(typed),max=maxMinutes();
  if(minutes<1||minutes>max){clearTyped(t('Choose 1 to {max} minutes.',{max:number(max)}));return false}
  clearTimeout(typedTimer);
  if(inProgress()&&!await ask(t('Set this interval to {minutes} min and discard progress?',{minutes:number(minutes)}),t('Set'))){clearTyped();return false}
  data.lengths[data.mode]=minutes;$(data.mode+'Length').value=minutes;typed='';clearTimeout(typedTimer);setMode(data.mode);
  $('status').textContent=t('Timer set to {minutes} min.',{minutes:number(minutes)});return true;
}
function showTyped(){
  const minutes=Number(typed),max=maxMinutes();
  $('status').textContent=minutes>=1&&minutes<=max?t('Press Enter to start {minutes} min, or Esc to cancel.',{minutes:number(minutes)}):t('Choose 1 to {max} minutes.',{max:number(max)});
  render();clearTimeout(typedTimer);typedTimer=setTimeout(()=>{if(typed)applyTyped()},1800);
}
function typeDigit(digit){
  if(data.deadline){$('status').textContent=t('Pause the timer to change its length.');return}
  if(typed.length>=3)return;
  typed=String(Number(typed+digit));showTyped();
}
function undoDigit(all){if(all||typed.length<2)clearTyped(t('Timer length unchanged.'));else{typed=typed.slice(0,-1);showTyped()}}
// The Start button applies any typed length first, so a click and Enter behave the same.
function toggleTimer(){$('start').click()}
async function breakNow(){
  if(!await applyTyped())return;
  if(data.mode!=='short'){if(inProgress()&&!await ask(t('Switch intervals and discard progress on this interval?'),t('Switch')))return;const gaveUp=data.mode==='focus'&&inProgress();setMode('short');if(gaveUp)pet?.puzzled()}
  if(!data.deadline)$('start').click();
}
// A button left focused by a mouse click would swallow Enter, so Enter could not start the timer.
// Keyboard activation (detail 0) keeps focus, so Tab then Enter still presses the focused button.
document.querySelector('.timer-panel').addEventListener('click',event=>{const button=event.target.closest('button');if(button&&event.detail>0)button.blur()});
function selectMode(mode){if(data.mode===mode)return;clearTyped();document.querySelector('[data-mode="'+mode+'"]').click()}
// Settings keeps the keyboard shortcut list; open it at that section.
function openShortcuts(){
  const frame=$('settings');
  if(frame.getAttribute('src')){try{frame.contentWindow.location.hash='#shortcuts'}catch{}}
  else{const url=new URL(frame.dataset.src,location.href);url.hash='shortcuts';frame.src=url.href}
  location.hash='#settings';
}
const shortcutHint=document.createElement('div');
shortcutHint.className='shortcut-hint';shortcutHint.setAttribute('role','status');shortcutHint.hidden=true;document.body.append(shortcutHint);
mountShortcuts({
  currentTab:()=>currentTab,
  frames:['growth','finance','habittify','todo','kanban','calendar','goals','notes','notepad','activity','settings'],
  frameOf:$,go:id=>{if(!window.lifeOsNav.isHidden(id))location.hash='#'+id},
  handlers:{
    'timer.toggle':toggleTimer,'timer.toggleAlt':toggleTimer,'timer.break':breakNow,'timer.reset':()=>{clearTyped();$('reset').click()},
    'timer.focus':()=>selectMode('focus'),'timer.short':()=>selectMode('short'),'timer.long':()=>selectMode('long'),
    'sound.toggle':()=>$('play').click(),'sound.next':()=>$('soundNext').click(),
    'app.theme':()=>$('theme').click(),'app.shortcuts':openShortcuts,
  },
  timer:{digit:typeDigit,hasDigits:()=>typed!=='',undoDigit},
  hint:text=>{shortcutHint.textContent=text;shortcutHint.hidden=!text},
});
const sceneEl=document.querySelector('.focus-scene');
function updateScene(){
  if(!sceneEl)return;
  const now=new Date(),h=now.getHours()+now.getMinutes()/60;
  const tS=Math.min(Math.max((h-6)/12,0),1),eS=Math.sin(Math.PI*tS);
  const tM=((((h-18)%24)+24)%24)/12,eM=Math.sin(Math.PI*tM);
  let day=0,warm=0;
  if(h>=5&&h<8)day=(h-5)/3;
  else if(h>=8&&h<17)day=1;
  else if(h>=17&&h<20)day=(20-h)/3;
  if(h>=5&&h<8)warm=Math.sin(Math.PI*(h-5)/3);
  else if(h>=16&&h<19)warm=Math.sin(Math.PI*(h-16)/3);
  const night=1-day,clamp=v=>Math.max(0,Math.min(1,v)),s=sceneEl.style;
  s.setProperty('--day-blend',day.toFixed(3));
  s.setProperty('--warm-blend',warm.toFixed(3));
  s.setProperty('--star-op',night.toFixed(3));
  s.setProperty('--firefly-op',clamp((night-.35)/.5).toFixed(3));
  s.setProperty('--shade-op',(night*.5).toFixed(3));
  s.setProperty('--sun-x',(8+tS*84).toFixed(2)+'%');
  s.setProperty('--sun-y',(94-eS*70).toFixed(2)+'%');
  s.setProperty('--sun-op',clamp(eS*6).toFixed(3));
  s.setProperty('--moon-x',(8+tM*84).toFixed(2)+'%');
  s.setProperty('--moon-y',(94-eM*70).toFixed(2)+'%');
  s.setProperty('--moon-op',clamp(eM*6).toFixed(3));
}
sceneEl&&sceneEl.classList.add('scene-instant');
updateScene();
requestAnimationFrame(()=>requestAnimationFrame(()=>sceneEl&&sceneEl.classList.remove('scene-instant')));
setInterval(updateScene,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateScene()});
