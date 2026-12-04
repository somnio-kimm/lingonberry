import {renderStudyIcon} from './study-icons.js';
import {escapeHtml as e} from './ui.js';
import {readDictionaryMeaningRows} from './word-example.js';
/** Canonical German/Chinese study patterns. Geometry and colours live in study-theme.css. */
export function renderStudySearch({id,value='',label='Search',controls='',afterInput=''}){
 return `<div class="card study-search">${controls}<input id="${e(id)}" class="input-field" type="search" inputmode="text" enterkeyhint="search" placeholder="${e(label)}" aria-label="${e(label)}" value="${e(value)}" autocomplete="off" autocapitalize="none">${afterInput}</div>`;
}
export function renderStudySearchWithFilters({id,value,label,filters}){
 return renderStudySearch({id,value,label,afterInput:`<div class="study-search-filters">${filters}</div>`});
}
/** Use native disclosure so opening a clue preserves the answer field and keyboard state. */
export function renderStudyHint({label,body,summaryId}){
 if(!body)return '';
 return `<details class="study-hint"><summary${summaryId?` id="${e(summaryId)}"`:''}>${e(label)}</summary><div class="study-hint-content">${body}</div></details>`;
}

/** The vocabulary quiz adds its own Next button to the normal dictionary sheet. */
export function appendStudySheetNext(overlay,nextButton,closeSelector){
 if(!nextButton)return;
 const actions=overlay.ownerDocument.createElement('div');
 actions.className='quiz-next-bar';
 actions.append(nextButton);
 const sheet=overlay.querySelector('.detail-sheet');
 sheet.insertBefore(actions,sheet.querySelector(':scope > .status-btns'));
 overlay.setAttribute('data-vocab-result','');
 overlay.querySelector(closeSelector).setAttribute('data-close-vocab-result','');
}

/** The existing dictionary sheet borrows the quiz's Next action while open. */
export function bindQuizWordDetails(trigger,nextButton,open){
 const slot=nextButton.parentElement;
 let closeSheet,active=true;
 trigger.onclick=()=>{
  if(!active||closeSheet)return;
  closeSheet=open({nextButton,onClose:()=>{
   closeSheet=undefined;
   if(!active)return;
   slot.append(nextButton);
   trigger.focus({preventScroll:true});
  }});
 };
 if(trigger.tagName!=='BUTTON')trigger.onkeydown=event=>{
  if(event.target===trigger&&['Enter',' '].includes(event.key)){event.preventDefault();trigger.click();}
 };
 return ()=>{
  active=false;
  trigger.onclick=null;trigger.onkeydown=null;
  closeSheet?.();
 };
}

function renderNumberedStudyText(number,html){
 return `<span class="study-numbered-text"><span class="study-sense-number">${number}. </span><span class="study-sense-text">${html}</span></span>`;
}

export function renderDictionaryMeanings(word,language,meaning){
 return readDictionaryMeaningRows(word,language,meaning).map((row,index)=>renderNumberedStudyText(index+1,renderSenseText(row))).join('');
}

function renderSenseText(row){
 if(typeof row==='string')return e(row);
 const {meaning,readings}=row;
 const label=readings.length?`<span class="study-sense-reading" lang="zh-Latn-pinyin">${e(readings.join(' / '))}</span> `:'';
 return label+e(meaning);
}

export function renderDictionarySenses(meanings,examples,{title,speakLabel,renderExample,readTranslation=example=>example.studyTranslation,noExample='',locale,includeUnpaired=true}){
 const byNumber=Array.from({length:meanings.length+1},()=>[]);
 examples.forEach(({word,example,number},index)=>{
  if(!example)return;
  const group=number??0;
  if(!group&&!includeUnpaired)return;
  const translation=readTranslation(example);
  byNumber[group].push(`<div class="study-example fc-example-block example-with-audio" data-sense-id="${e(word.id)}"><button type="button" class="example-speak word-listen" data-example="${index}" aria-label="${e(speakLabel)}">🔊</button>${renderExample(example,word)}${translation&&translation!==example.text?`<div class="example-translation" lang="${e(locale)}">${e(translation)}</div>`:''}</div>`);
 });
 const senses=meanings.map((row,index)=>{
  const group=byNumber[index+1];
  return `<div class="study-dictionary-sense"><div class="study-sheet-meaning" lang="${e(locale)}">${renderNumberedStudyText(index+1,renderSenseText(row))}</div>${group.length?`<div class="study-examples study-sense-examples">${group.join('')}</div>`:''}</div>`;
 }).join('');
 const unpaired=byNumber[0].join('');
 const extra=unpaired?`<div class="study-examples"><h3>${e(title)}</h3>${unpaired}</div>`:'';
 const message=noExample&&!examples.some(row=>row.example)?`<p class="muted">${e(noExample)}</p>`:'';
 return `<div class="study-dictionary-senses">${senses}${extra}${message}</div>`;
}

export function renderStudyTabs({label,options,selected,attribute,variant='form'}){
 if(!/^data-[a-z]+(?:-[a-z]+)*$/u.test(attribute))throw new Error('Study tabs require a safe data attribute');
 if(!['form','listening'].includes(variant))throw new Error('Unknown study tabs variant');
 return `<div class="${variant==='listening'?'listening-mode-controls':'form-mode-controls'}" role="group" aria-label="${e(label)}">${options.map(({value,label})=>`<button type="button" ${variant==='listening'?'class="btn-small" ':''}${attribute}="${e(value)}" aria-pressed="${selected===value}">${e(label)}</button>`).join('')}</div>`;
}
export function renderStudyQuizHeader({title}){
 return `<div class="vocab-quiz-header"><div class="section-title">${e(title)}</div></div>`;
}
export function renderStudyReferenceHeading({word,origin}){
 return `<header class="study-reference-header"><h3 class="study-reference-heading">${e(word)}</h3>${origin?`<p class="study-reference-origin root-origin">${e(origin)}</p>`:''}</header>`;
}

/** Standard Review answer geometry; callers supply escaped or trusted rendered values. */
export function renderStudyReviewAnswer({label,valueHtml,correct=false,lang='',strike=true,only=false}){
 return `<p class="wrong-answer-row ${correct?'wrong-correct-line':'wrong-user-line'}${only?' wrong-only':''}"><span class="wrong-answer-label">${e(label)}:</span> <span class="${correct?'correct-answer':'wrong-answer-value--wrong'}"${lang?` lang="${e(lang)}"`:''}>${!correct&&strike?`<del>${valueHtml}</del>`:valueHtml}</span></p>`;
}

const filterOptionLabel=({label,count})=>count===undefined?e(label):`${e(label)} (${e(count)})`;
export function renderStudyFilterPick(title,value,valueAttribute=''){
 return `<span class="filter-fold-pick-l">${e(title)}</span><span class="filter-fold-pick-v" ${valueAttribute}>${value}</span>`;
}
const filterDivider='<div class="filter-split-divider"></div>';
export function renderStudyFilterTags({options,selected,attribute}){
 if(!/^data-[a-z]+(?:-[a-z]+)*$/u.test(attribute))throw new Error('Study filters require a safe data attribute');
 return options.map(option=>{
  const active=selected===option.value;
  return `<button type="button" class="wl-filter ${active?'active':''}" ${attribute}="${e(option.value)}" aria-pressed="${active}" ${option.disabled&&!active?'disabled':''}>${filterOptionLabel(option)}</button>`;
 }).join('');
}

export function renderStudyTagFilterGroup({title,options,selected,attribute}){
 return `<div class="filter-split-head">${e(title)}</div><div class="wl-filter-row" role="group" aria-label="${e(title)}">${renderStudyFilterTags({options,selected,attribute})}</div>`;
}

export function renderStudyFilterPanel({title,open=false,picks='',body,panelClass='study-filter-panel'}){
 return `<details class="filter-fold filter-fold--combined ${e(panelClass)}" ${open?'open':''}><summary class="filter-fold-sum filter-fold-sum--combined"><div class="filter-fold-sum-head"><span class="filter-fold-k filter-fold-k--panel">${e(title)}</span></div>${picks?`<div class="filter-fold-sum-picks">${picks}</div>`:''}</summary><div class="filter-fold-body filter-fold-split">${body}</div></details>`;
}

/** Shared Study filters for status and part of speech. Extra controls use the same panel. */
export function renderStudyFilters({title,status,pos,open=false,extraBody='',beforeGroups='',beforePicks=''}){
 const picks=beforePicks+[status,pos].map(group=>{
  const selected=group.options.find(option=>option.value===group.selected)||group.options[0];
  return renderStudyFilterPick(group.title,filterOptionLabel(selected));
 }).join('');
 const body=[beforeGroups,renderStudyTagFilterGroup({...status,attribute:'data-f'}),renderStudyTagFilterGroup({...pos,attribute:'data-tag'}),extraBody].filter(Boolean).join(filterDivider);
 return renderStudyFilterPanel({title,open,picks,body});
}

/** Combined filter geometry shared with the established Review screens. */
export function renderStudyReviewFilters({groups,open=false,title='Filters',summaryCounts=false}){
 const picks=groups.map(group=>{
  const current=group.options.find(option=>option.value===group.selected)??group.fallback;
  return renderStudyFilterPick(group.title,current?(summaryCounts?filterOptionLabel(current):e(current.label)):'');
 }).join('');
 const body=groups.map(group=>{
  const buttons=group.options.map(option=>{
   const active=group.selected===option.value;
   return `<button type="button" class="wl-filter ${active?'active':''}" data-review-filter="${e(group.key)}" data-value="${e(option.value)}" aria-pressed="${active}">${filterOptionLabel(option)}</button>`;
  }).join('');
  return `<div class="filter-split-head">${e(group.title)}</div><div class="wl-filter-row" role="group" aria-label="${e(group.title)}">${buttons}</div>`;
 }).join(filterDivider);
 return renderStudyFilterPanel({title,open,picks,body,panelClass:'wrong-filter-panel'});
}

export function bindStudyReviewFilters(host,{setOpen,setFilter}){
 const fold=host.querySelector('.wrong-filter-panel');
 if(!fold)return()=>{};
 fold.ontoggle=()=>{if(fold.isConnected)setOpen(fold.open);};
 const buttons=[...fold.querySelectorAll('[data-review-filter]')];
 for(const button of buttons)button.onclick=()=>{
  setOpen(fold.open);
  setFilter(button.dataset.reviewFilter,button.dataset.value);
 };
 return()=>{
  fold.ontoggle=null;
  for(const button of buttons)button.onclick=null;
 };
}

/** Reset belongs beside the answer area, separate from Submit / Skip. */
export function renderStudyReset({label,id,attribute}){
 if(attribute&&!/^data-[a-z]+(?:-[a-z]+)*$/u.test(attribute))throw new Error('Reset requires a safe data attribute');
 return `<button type="button" class="study-reset" ${id?`id="${e(id)}"`:''} ${attribute?`${attribute}`:''} aria-label="${e(label)}" title="${e(label)}">${renderStudyIcon('reset')}</button>`;
}
