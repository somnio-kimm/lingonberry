import {escapeHtml as escape} from './ui.js';
import {APP_VERSION,REPOSITORY_URL,SUPPORT_URL} from './app-config.js';
import {collectBugDiagnostics} from './bug-diagnostics.js';
import {prepareBugReport} from './bug-report.js';
/** One Settings view. Language adapters own persisted progress and reset semantics. */
export function renderSettings(host,{values,labels:t,onChange,onPackages,onLicence,onReset,haptic,reportContext,selection,onSelect,canReset=true}) {
 let active=true,timer,toast;
 function showToast(text){if(!active)return;toast?.remove();clearTimeout(timer);toast=document.createElement('div');toast.className='settings-toast visible';toast.setAttribute('role','status');toast.textContent=text;host.append(toast);timer=setTimeout(()=>toast?.remove(),2500);}
 const toggle=(id,key,label)=>`<div class="set-line"><span class="set-k" id="${id}-label">${escape(label)}</span><button type="button" class="toggle-switch toggle-compact ${values[key]?'on':''}" id="${id}" role="switch" aria-labelledby="${id}-label" aria-checked="${!!values[key]}"></button></div>`;
 host.innerHTML=`<div class="set-page"><div class="set-card set-appearance-card">
  <div class="set-line set-line--stack"><span class="set-k">${t.appearance}</span><div class="set-seg" data-role="theme" role="group" aria-label="${t.appearance}">${['light','dark','system'].map(value=>`<button type="button" class="set-seg-btn ${values.theme===value?'active':''}" data-theme-choice="${value}" aria-pressed="${values.theme===value}">${t[value]}</button>`).join('')}</div></div>

 </div><div class="set-card set-download-card"><div class="language-selectors">
  <label for="target"><span>${t.target}</span><select id="target" ${!selection.targets.length?'disabled':''}><option value="">${t.target}</option>${selection.targets.map(item=>`<option value="${escape(item.id)}" ${selection.target===item.id?'selected':''}>${escape(item.name)}</option>`).join('')}</select></label>
  <label for="explanation"><span>${t.explanation}</span><select id="explanation" ${!selection.explanations.length?'disabled':''}><option value="">${t.explanation}</option>${selection.explanations.map(item=>`<option value="${escape(item.id)}" ${selection.explanation===item.id?'selected':''}>${escape(item.name)}</option>`).join('')}</select></label></div>${selection.message?`<p class="set-hint" role="status">${escape(selection.message)}</p>`:''}<div class="set-package-action"><button type="button" class="set-action-button" id="manage-packages">${t.downloadedPackages}</button></div></div>
 <div class="set-card set-preferences-card">${toggle('set-haptic','hapticEnabled',t.haptic)}<div class="set-hr"></div>${toggle('set-answer-sounds','soundEnabled',t.answerSounds)}<div class="set-hr"></div>${toggle('set-hide-resolved','autoRemoveResolvedWrongs',t.autoRemove)}</div>
 <div class="set-card set-action-card"><button type="button" class="set-action-button set-bug-send" id="set-bug-send">${t.sendReport}</button><button type="button" class="set-danger set-action-button" id="set-reset" ${canReset?'':'disabled'}>${t.eraseStudy}</button></div>
 <div class="set-card set-footer-card"><div class="set-footer-actions"><a class="set-support set-action-button" href="${SUPPORT_URL}" target="_blank" rel="noopener noreferrer">${t.support}</a><a class="set-action-button set-github" href="${REPOSITORY_URL}" target="_blank" rel="noopener noreferrer">GitHub</a>
 <button type="button" class="set-action-button" id="set-privacy" aria-haspopup="dialog">${t.privacyPolicy}</button><button type="button" class="set-action-button" id="set-help" aria-haspopup="dialog">${t.helpAndSupport}</button></div><div class="set-meta"><span class="set-meta-ver">v${APP_VERSION}</span><button type="button" class="set-textbtn" id="set-license">${t.licence}</button></div></div></div>
 <dialog class="set-document">
  <div class="set-document-bar"><form method="dialog"><button type="submit" class="btn-small" autofocus>${t.close}</button></form></div>
  <iframe title="${escape(t.helpAndSupport)}"></iframe>
 </dialog>
 <dialog class="report-review" aria-labelledby="report-review-title" aria-describedby="report-review-disclosure">
  <h2 id="report-review-title">${escape(t.reportReview)}</h2>
  <p id="report-review-disclosure">${escape(t.reportDisclosure)}</p>
  <pre class="report-diagnostics" tabindex="0" aria-label="${escape(t.reportReview)}"></pre>
  <p class="report-diagnostics-unavailable" hidden>${escape(t.reportDetailsUnavailable)}</p>
  <div class="report-review-actions">
   <button type="button" class="set-action-button" id="report-blank" autofocus>${escape(t.reportBlank)}</button>
   <button type="button" class="set-action-button" id="report-include">${escape(t.reportInclude)}</button>
   <button type="button" class="set-textbtn" id="report-cancel">${escape(t.cancel)}</button>
  </div>
 </dialog>`;
 host.querySelectorAll('[data-theme-choice]').forEach(button=>button.onclick=()=>{haptic();onChange('theme',button.dataset.themeChoice);});
 for(const [id,key] of [['set-haptic','hapticEnabled'],['set-answer-sounds','soundEnabled'],['set-hide-resolved','autoRemoveResolvedWrongs']])host.querySelector('#'+id).onclick=()=>{const enabled=!values[key];onChange(key,enabled);if(key!=='hapticEnabled'||enabled)haptic();};
 host.querySelector('#target').onchange=event=>onSelect('target',event.target.value);host.querySelector('#explanation').onchange=event=>onSelect('explanation',event.target.value);
 host.querySelector('#manage-packages').onclick=onPackages;host.querySelector('#set-license').onclick=()=>{haptic();onLicence();};
 const documentDialog=host.querySelector('.set-document'),documentFrame=documentDialog.querySelector('iframe');
 function openDocument(file,title){
  documentDialog.setAttribute('aria-label',title);
  documentFrame.title=title;
  documentFrame.src=`./${file}.html#${values.uiLanguage==='ko'?'ko':'en'}`;
  documentDialog.showModal();
 }
 host.querySelector('#set-privacy').onclick=()=>openDocument('privacy',t.privacyPolicy);
 host.querySelector('#set-help').onclick=()=>openDocument('support',t.helpAndSupport);
 documentDialog.onclose=()=>documentFrame.removeAttribute('src');
 host.querySelector('#set-reset').onclick=async()=>{
  if(!confirm(t.resetConfirm))return;haptic();
  try{const warning=await onReset();showToast(warning?t.resetPartial:t.resetDone);}catch{showToast(t.resetFailed);}
 };
 const reportButton=host.querySelector('#set-bug-send'),review=host.querySelector('.report-review');
 const preview=review.querySelector('.report-diagnostics'),include=review.querySelector('#report-include');
 reportButton.onclick=async()=>{
  haptic();if(!navigator.onLine){showToast(t.reportOffline);return;}
  reportButton.disabled=true;
  let diagnostics='';
  try{
   const context={...reportContext(),webVersion:APP_VERSION,uiLanguage:values.uiLanguage,theme:values.theme};
   diagnostics=await collectBugDiagnostics(context);
  }catch{}
  if(!active)return;
  reportButton.disabled=false;
  preview.textContent=diagnostics;
  preview.hidden=!diagnostics;
  review.querySelector('.report-diagnostics-unavailable').hidden=!!diagnostics;
  include.disabled=!diagnostics;
  review.showModal();
 };
 function openReport(diagnostics=''){
  review.close();
  if(!navigator.onLine){showToast(t.reportOffline);return;}
  try{location.assign(prepareBugReport({app:reportContext().app,diagnostics}).url);}
  catch{showToast(t.reportFailed);}
 }
 review.querySelector('#report-blank').onclick=()=>openReport();
 include.onclick=()=>openReport(preview.textContent);
 review.querySelector('#report-cancel').onclick=()=>review.close();
 review.onclose=()=>{
  if(review.open)return;
  preview.textContent='';
  if(active)reportButton.focus({preventScroll:true});
 };
 host.dataset.viewState='ready';return()=>{active=false;if(review.open)review.close();if(documentDialog.open)documentDialog.close();clearTimeout(timer);toast?.remove();};
}
