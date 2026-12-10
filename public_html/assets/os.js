import { mountFocusAudio } from './focus-audio.js?v=polish-1';
import { remainingSeconds, nextMode } from './timer.mjs';
import { withDefaults, visibleTags, nextColor, saveTag, removeTag, sessionRecord, PALETTE } from './focus-tags.js?v=tags-1';
import { mountDashboard, refreshDashboard } from './dashboard.js?v=polish-1';
import { mountMobileNavigation } from './mobile-nav.js?v=issue19-1';
await window.appStorageReady;
mountDashboard();
const $=id=>document.getElementById(id);
document.querySelector('nav a[href="#goals"]')?.insertAdjacentHTML('beforebegin','<a href="#calendar"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 11h18"/></svg> Calendar</a>');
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
document.querySelector('nav a[href="#notes"]')?.insertAdjacentHTML('beforebegin','<a href="#notepad"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16v16H4z"/><path d="M8 2v4m8-4v4M8 10h8m-8 4h8"/></svg> Notepad</a>');
document.querySelector('nav a[href="#focus"]')?.insertAdjacentHTML('beforebegin','<a href="#growth"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21V11M12 16C3 16 3 6 3 6s9 0 9 10Zm0-5C12 3 21 3 21 3s0 8-9 8Z"/></svg> Growth</a>');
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
// Several people can share one device, so always show whose workspace is open.
fetch('/credentials.php',{headers:{Accept:'application/json'},cache:'no-store',redirect:'error'}).then(response=>response.ok?response.json():null).then(account=>{
  if(typeof account?.username!=='string')return;
  const chip=document.createElement('a');
  chip.href='#settings';chip.className='account-chip';
  chip.textContent=Array.from(account.username).slice(0,2).join('').toUpperCase();
  chip.title=`Signed in as ${account.username}${account.role==='admin'?' (administrator)':''}`;
  chip.setAttribute('aria-label',`${chip.title}. Open account settings`);
  $('theme').before(chip);
}).catch(()=>{});
let data;try{data=JSON.parse(appStorage.getItem('edi_focus_v1'))}catch{}
data=withDefaults(data);
let storageFailed=false;
let focusAudio=null;
// Adopt focus state saved by another tab or device so the timer and Overview agree.
addEventListener('app-storage-change',()=>{const raw=appStorage.getItem('edi_focus_v1');if(!raw||raw===JSON.stringify(data))return;let next;try{next=JSON.parse(raw)}catch{return}if(!next||typeof next!=='object')return;data=withDefaults(next);for(const mode of ['focus','short','long'])$(mode+'Length').value=data.lengths[mode];focusAudio?.sync(data.soundtrack);renderTags();render()});
function save(){try{appStorage.setItem('edi_focus_v1',JSON.stringify(data))}catch{if(!storageFailed){storageFailed=true;$('status').textContent='Unable to save focus data to the server.'}}}
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function applyTheme(theme){document.documentElement.dataset.theme=theme;try{for(const key of ['edi_os_theme','edifinance_theme','habittify_theme','edi_kanban_theme','edi_goals_theme','edi_notes_theme'])appStorage.setItem(key,theme)}catch{}for(const id of ['growth','finance','habittify','kanban','calendar','goals','notes','notepad','settings']){const doc=$(id).contentDocument;if(doc)doc.documentElement.dataset.theme=theme}const sunIcon=document.querySelector('.sun-icon'),moonIcon=document.querySelector('.moon-icon');if(sunIcon&&moonIcon){sunIcon.style.display=theme==='dark'?'none':'block';moonIcon.style.display=theme==='dark'?'block':'none'}}
let theme='dark';try{theme=appStorage.getItem('edi_os_theme')||appStorage.getItem('edifinance_theme')||theme}catch{}applyTheme(theme);
$('theme').onclick=()=>applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');
for(const id of ['growth','finance','habittify','kanban','calendar','goals','notes','notepad','settings'])$(id).addEventListener('load',()=>{const root=$(id).contentDocument.documentElement;root.dataset.theme=document.documentElement.dataset.theme;new MutationObserver(()=>{if(root.dataset.theme!==document.documentElement.dataset.theme)applyTheme(root.dataset.theme)}).observe(root,{attributes:true,attributeFilter:['data-theme']})});
function route(){const id=['dashboard','growth','focus','finance','habittify','kanban','calendar','goals','notes','notepad','settings'].includes(location.hash.slice(1))?location.hash.slice(1):'dashboard';for(const key of ['dashboard','growth','focus','finance','habittify','kanban','calendar','goals','notes','notepad','settings']){$(key).hidden=key!==id;if(key===id&&$(key).dataset.src&&!$(key).getAttribute('src'))$(key).src=$(key).dataset.src}document.querySelectorAll('nav a').forEach(a=>a.setAttribute('aria-current',a.hash==='#'+id?'page':'false'));document.title='Edi Life OS · '+(id==='dashboard'?'Overview':id[0].toUpperCase()+id.slice(1));if(id==='dashboard'){appStorage.sync();refreshDashboard()}if(id==='goals')$('goals').contentWindow?.postMessage({type:'goals-refresh'},location.origin);if(id==='finance')$('finance').contentWindow?.postMessage({type:'finance-refresh'},location.origin);if(id==='growth')$('growth').contentWindow?.postMessage({type:'growth-refresh'},location.origin);if(id==='calendar')$('calendar').contentWindow?.postMessage({type:'calendar-refresh'},location.origin)}
addEventListener('hashchange',route);route();
function render(){const seconds=remainingSeconds(data,Date.now());const label=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');$('clock').textContent=label;$('navTimer').textContent=data.deadline?label:'';$('start').textContent=data.deadline?'Pause':data.mode==='focus'?'Start focus':'Start break';$('cycle').textContent=`Session ${data.round%4+1} of 4`;document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===data.mode)));const today=data.history.filter(h=>h.day===day());$('completed').textContent=today.length;$('minutes').textContent=today.reduce((n,h)=>n+h.minutes,0);}
function setMode(mode){data.mode=mode;data.deadline=null;data.remaining=data.lengths[mode]*60;save();render()}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{if(data.deadline||data.remaining!==data.lengths[data.mode]*60){if(!confirm('Switch intervals and discard progress on this interval?'))return}setMode(b.dataset.mode)});
$('start').onclick=()=>{if(data.deadline){data.remaining=remainingSeconds(data,Date.now());data.deadline=null}else{data.deadline=Date.now()+data.remaining*1000}save();render()};
$('reset').onclick=()=>{if(confirm('Reset this interval?'))setMode(data.mode)};
function tick(){if(data.deadline&&remainingSeconds(data,Date.now())===0){if(data.mode==='focus'){data.round++;data.history.push(sessionRecord(data,day()))}const next=nextMode(data.mode,data.round);setMode(next);$('status').textContent=next==='focus'?'Break complete. Ready for another session?':'Session complete. Time for a break.';}render()}
setInterval(tick,500);document.addEventListener('visibilitychange',tick);tick();
// ── Focus tags: pick what this session is for. Click a pill to select it (click again to clear),
// double-click, long-press or press F2 to edit it, and + to add one.
const esc=value=>lifeOsHtml.escapeHtml(value);
let tagEditing=null,tagColor=PALETTE[0];
function renderTags(){
  $('tags').innerHTML=visibleTags(data).map(t=>`<button type="button" class="tag-pill" data-tag="${esc(t.id)}" style="--tag:${esc(t.color)}" aria-pressed="${t.id===data.activeTag}" title="Click to select · double-click to edit"><i class="tag-dot" aria-hidden="true"></i>${esc(t.name)}</button>`).join('')+'<button type="button" class="tag-pill tag-add" aria-label="Add a tag" title="Add a tag">+</button>';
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
  $('tagSave').textContent=tag?'Save':'Add';$('tagDelete').hidden=!tag;
  syncTagColor();$('tagForm').hidden=false;$('tagName').focus();$('tagName').select();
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
  if(error){$('tagName').setCustomValidity(error);$('tagName').reportValidity();return}
  if(!tagEditing&&data.tags.length>before)data.activeTag=data.tags[data.tags.length-1].id; // a tag you just made is the one you want
  save();renderTags();closeTagForm();
});
$('tagDelete').onclick=()=>{if(tagEditing){removeTag(data,tagEditing);save();renderTags()}closeTagForm()};
$('tagCancel').onclick=closeTagForm;
$('tagForm').addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();closeTagForm()}});
renderTagColors();renderTags();

for(const mode of ['focus','short','long'])$(mode+'Length').value=data.lengths[mode];
$('saveSettings').onclick=()=>{const next={};for(const mode of ['focus','short','long']){const input=$(mode+'Length');if(!input.reportValidity())return;next[mode]=Number(input.value)}if((data.deadline||data.remaining!==data.lengths[data.mode]*60)&&!confirm('Save durations and reset this interval?'))return;data.lengths=next;setMode(data.mode);$('status').textContent='Timer settings saved.'};
focusAudio=mountFocusAudio(data.soundtrack,settings=>{data.soundtrack=settings;save();});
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
