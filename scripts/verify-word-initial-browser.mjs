import {searchWordList,verifyPinnedSearch} from './browser-study-helpers.mjs';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';
import {startServer} from './dev-server.mjs';
const server=await startServer(),directory=join(tmpdir(),'lingonberry-word-initials');let browser;
async function openFilters(page){
 const fold=page.locator('.study-search-filters .filter-fold');
 if(!await fold.evaluate(node=>node.open))await fold.locator('summary').click();
}
try{
 browser=await chromium.launch({headless:true});const page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>document.documentElement.dataset.catalogState==='ready');await mkdir(directory,{recursive:true});
 const coverage=await page.evaluate(async()=>{
  const {createWordInitialIndex}=await import('/js/shared/word-initial-index.js'),catalog=await fetch('/catalog.json').then(r=>r.json()),result=[];
  for(const language of ['en','de','zh','ja']){const row=catalog.find(row=>row.id===language+'-core'),core=await fetch(row.url).then(r=>r.json()),index=createWordInitialIndex(language),options=index.readOptions(core.entries),indexed=options.filter(row=>row.value!=='all').reduce((total,row)=>total+row.count,0);if(indexed!==core.entries.length)throw new Error('An initial partition lost dictionary entries');result.push({language,entries:core.entries.length,other:options.find(row=>row.value==='#').count});}
  return result;
 });assert.equal(coverage.length,4);
 let scenarios=0;
 for(const language of ['en','de','zh','ja'])for(const locale of ['en','ko'])for(const width of [390,1024])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:1000});await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>document.documentElement.dataset.catalogState==='ready'&&document.querySelector('main').dataset.viewState==='ready');
  const fixture=await page.evaluate(async({language,locale,theme})=>{
   localStorage.clear();document.querySelectorAll('.quiz-feedback-burst').forEach(node=>node.remove());document.documentElement.dataset.theme=theme;document.documentElement.lang=locale==='ko'?'ko':'en-GB';document.querySelector('#style-de').disabled=['zh','ja'].includes(language);document.querySelector('#style-zh').disabled=!['zh','ja'].includes(language);
   const names={en:['answer','answer','apple','boat','book','bifurcation'],de:['Antwort','antworten','Apfel','Boot','Buch','Bifurkation'],zh:['答复','达到','大米','书','水','树'],ja:['学校','書く','傘','橋','本','剥製']},readings={zh:['da2 fu4','da2 dao4','da4 mi3','shu1','shui3','shu4'],ja:['がっこう','かく','かさ','はし','ほん','はくせい']},meanings={en:['answer','respond','apple','boat','book','bifurcation'],de:['answer','answer','apple','boat','book','bifurcation'],zh:['reply','reach','rice','book','water','tree'],ja:['school','write','umbrella','bridge','book','taxidermy']},korean={en:['답','답하다','사과','배','책','분기'],de:['답','답하다','사과','배','책','분기'],zh:['답변','도달하다','쌀','책','물','나무'],ja:['학교','쓰다','우산','다리','책','박제']},levels={en:['IELTS 1.0–3.5','IELTS 8.5–9.0'],de:['A1','C2'],zh:['1','7'],ja:['N5','N1']},ids=['a-noun','a-verb','a-other','b-learning','b-new','other-level'];
   const study={targetLanguage:language,explanationLanguage:locale,studyVersion:'1.0.0',entries:names[language].map((word,i)=>({id:ids[i],word,partOfSpeech:i===1?'verb':language==='zh'?'Noun':'noun',level:levels[language][i===5?1:0],meaning:(locale==='ko'?korean[language]:meanings[language])[i],pronunciation:readings[language]?.[i],...(language==='de'&&i!==1?{article:['die',null,'der','das','das','die'][i]}:{})}))};
   const [{presentationDefinitions},{germanWords,chineseWords},{studyWords,studyProfiles}]=await Promise.all([import('/js/presentation/index.js'),import('/js/presentation/words.js'),import('/js/presentation/study-profiles.js')]),words=(language==='de'?germanWords:language==='zh'?chineseWords:studyWords)(study),target=words.find(word=>word.id==='b-learning'),question={id:'initial-history',mode:'vocabinput',locale,contentVersion:'1.0.0',word:target,prompt:target.studyMeaning,answer:target.lemma||target.hanzi,acceptedAnswers:[target.lemma||target.hanzi],example:{de:target.lemma||target.hanzi}};
   let readHistory;
   if(language==='de'){const {createStore}=await import('/languages/de/js/core/store.js'),store=createStore(localStorage);store.setReviewContent(study);store.setWordStatus(target.id,'learning');store.recordQuizAnswer('vocabinput',question,'saved wrong answer',false);readHistory=()=>JSON.stringify(JSON.parse(localStorage.getItem('learn-language.de.progress.v1')).quizAnswers);}
   else if(language==='zh'){const {Store}=await import('/languages/zh/js/services/store.js');Store.setReviewContent(study);localStorage.setItem('learn-language.zh.srsById',JSON.stringify({[target.id]:{level:2}}));Store.addWrong({wordId:target.id,wordHanzi:target.hanzi,hskLevel:1,mode:'vocabinput',question,userAnswer:'saved wrong answer',correctAnswer:target.hanzi});readHistory=()=>localStorage.getItem('learn-language.zh.wrong');}
   else{const {createLexiconStore}=await import('/js/shared/lexicon-store.js'),store=createLexiconStore(localStorage,studyProfiles[language]);store.setWordStatus(target.id,'learning');store.record(question,'saved wrong answer',false);readHistory=()=>JSON.stringify(JSON.parse(localStorage.getItem(`learn-language.${language}.lexicon.v1`)).wrongs);}
   const history=readHistory(),{createPresentation}=await presentationDefinitions[language].load(),host=document.createElement('section');document.querySelector('main').replaceChildren(host);let app,cleanup;const refresh=()=>{cleanup?.();cleanup=app.render('wordlist',host);};app=createPresentation({language,navigate(){},refresh,onPreferences(){}});app.setStudy(study);app.setPreferences({uiLanguage:locale,theme,hapticEnabled:false});refresh();
   window.initialReadHistory=readHistory;window.initialHistory=history;window.initialApp=app;window.initialClose=()=>{cleanup?.();app.stop();};window.initialLeaveAndReturn=()=>{cleanup?.();cleanup=app.render('home',host);cleanup?.();cleanup=app.render('wordlist',host);};window.initialChangeLevel=()=>{cleanup?.();app.settings.change(language==='zh'?'hskLevels':'studyLevel',language==='zh'?[7]:levels[language][1]);cleanup=app.render('wordlist',host);};
   return {first:language==='ja'?'か':language==='zh'?'D':'A',second:language==='ja'?'は':language==='zh'?'S':'B',firstCount:language==='en'?2:3,book:names[language][4],label:locale==='ko'?(language==='ja'?'가나 행':language==='zh'?'병음 첫 글자':'알파벳'):(language==='ja'?'Kana Group':language==='zh'?'Pinyin Initial':'Alphabet')};
  },{language,locale,theme});
  const initials=page.locator('[data-word-initial]'),chooseInitial=value=>initials.locator(`[data-initial-value="${value}"]`).click(),rows=page.locator('#wordlist-results .wl-row'),search=page.locator('#search-input');
  await search.waitFor();await openFilters(page);await initials.waitFor();
  assert.equal(await page.locator('main h2').count(),0);
  await searchWordList(page,fixture.book);
  await verifyPinnedSearch(page,search);
  assert.ok(await page.locator('.filter-fold').evaluate(node=>node.open));
  await searchWordList(page,'');
  const controlLayout=await search.evaluate(node=>{
   const card=node.closest('.study-search'),body=card.querySelector('.filter-fold-body'),order=['#search-input','[data-word-initial]','[data-f=all]','[data-tag=all]'].map(selector=>card.querySelector(selector));
   return {ordered:order.every((element,i)=>element&&(i===0||Boolean(order[i-1].compareDocumentPosition(element)&Node.DOCUMENT_POSITION_FOLLOWING))),rows:[...body.querySelectorAll('.wl-filter-row')].map(row=>[getComputedStyle(row).overflowX,getComputedStyle(row).flexWrap,getComputedStyle(row.firstElementChild).flexShrink])};
  });
  assert.deepEqual(controlLayout,{ordered:true,rows:[['auto','nowrap','0'],['auto','nowrap','0'],['auto','nowrap','0']]});
  assert.equal(await initials.getAttribute('aria-label'),fixture.label);assert.equal(await initials.getAttribute('role'),'group');
  await chooseInitial(fixture.first);assert.equal(await rows.count(),fixture.firstCount);if(language==='en')assert.equal(await page.locator('[data-word=a-noun]').getAttribute('data-sense-count'),'2');assert.equal(await page.locator('#wordlist-results [data-word=other-level],#wordlist-results [data-id=other-level]').count(),0);
  await page.evaluate(()=>{window.initialSearchNode=document.querySelector('#search-input');});await searchWordList(page,fixture.book);await page.waitForFunction(value=>document.querySelector('#wordlist-results').dataset.query===value,fixture.book);assert.equal(await rows.count(),0);assert.ok(await search.evaluate(node=>node===document.activeElement&&node===window.initialSearchNode),'Search focus/node must survive initial-option updates');await chooseInitial(fixture.second);assert.equal(await rows.count(),1);assert.equal(await page.locator('#wordlist-results').getAttribute('data-initial'),fixture.second);
  await searchWordList(page,'');await page.waitForFunction(()=>document.querySelector('#wordlist-results').dataset.query==='');assert.equal(await rows.count(),2);const fold=page.locator('.filter-fold');if(!await fold.evaluate(node=>node.open))await fold.locator('summary').click();await page.locator('[data-tag=noun]').click();assert.equal(await initials.getAttribute('data-selected'),fixture.second,'Initial must survive same-route POS redraws');assert.equal(await rows.count(),2);await page.locator('[data-f=learning]').click();assert.equal(await initials.getAttribute('data-selected'),fixture.second,'Initial must survive same-route study-status redraws');assert.equal(await rows.count(),1);assert.equal(await rows.first().getAttribute(language==='de'||language==='zh'?'data-id':'data-word'),'b-learning');
  assert.ok(await page.locator('body').evaluate(node=>node.scrollWidth<=innerWidth));await page.locator('main').screenshot({path:join(directory,`${language}-${locale}-${width}-${theme}.png`),fullPage:true});assert.equal(await page.evaluate(()=>window.initialReadHistory()),await page.evaluate(()=>window.initialHistory));
  await fold.locator('summary').click();
  const initialSummary=page.locator('[data-word-initial-summary]');assert.ok(await initialSummary.isVisible());assert.equal(await initialSummary.innerText(),fixture.second);
  await page.evaluate(()=>window.initialLeaveAndReturn());await search.waitFor();await openFilters(page);await initials.waitFor();assert.equal(await initials.getAttribute('data-selected'),'all','New navigation resets the initial');await chooseInitial(fixture.second);
  await page.evaluate(()=>window.initialChangeLevel());await search.waitFor();await openFilters(page);await initials.waitFor();assert.equal(await initials.getAttribute('data-selected'),'all');assert.equal(await page.evaluate(()=>window.initialReadHistory()),await page.evaluate(()=>window.initialHistory));await page.evaluate(()=>window.initialClose());scenarios++;
 }
 const direct=await page.evaluate(async()=>{
  const {renderLexiconWordList}=await import('/js/shared/lexicon-wordlist-view.js'),host=document.querySelector('main'),words=[{id:'alpha',lemma:'alpha',studyMeaning:'first'},{id:'beta',lemma:'beta',studyMeaning:'second'}];let cleanup,initial='all';
  const values={t:key=>key,query:'',filters:'',getWords:()=>words,readStatus:()=> 'new',renderHeading:word=>word.lemma,renderTags:()=>'',renderPreview:()=>''},actions={bindFilters(){},setQuery(){},openWord(){},speakWord(){}};
  const selectB=()=>host.querySelector('[data-initial-value=B]').click();
  const renderUncontrolled=()=>{cleanup?.();cleanup=renderLexiconWordList(host,values,actions);};renderUncontrolled();selectB();renderUncontrolled();const reset=host.querySelector('[data-word-initial]').dataset.selected==='all';
  const renderControlled=()=>{cleanup?.();cleanup=renderLexiconWordList(host,{...values,selectedInitial:initial},{...actions,setInitial:value=>{initial=value;}});};renderControlled();selectB();renderControlled();const retained=host.querySelector('[data-word-initial]').dataset.selected==='B'&&host.querySelectorAll('[data-word]').length===1;cleanup();return {reset,retained};
 });assert.deepEqual(direct,{reset:true,retained:true});
 await page.evaluate(async()=>{
  window.initialClose?.();const {renderLexiconWordList}=await import('/js/shared/lexicon-wordlist-view.js');window.focusQuery='';window.focusSpoken=[];
  const words=[{id:'focus-a',studyMeaning:'first',lemma:'alpha'},{id:'focus-b',studyMeaning:'second',lemma:'beta'}];
  window.focusListCleanup=renderLexiconWordList(document.querySelector('main'),{t:x=>x,query:'',filters:'',language:'en',locale:'en',getWords:()=>words.filter(word=>word.lemma.includes(window.focusQuery)),readStatus:()=> 'new',renderHeading:word=>word.lemma,renderTags:()=>'',renderPreview:()=>''},{bindFilters(){},setQuery:value=>window.focusQuery=value,openWord(){throw new Error('Speaker opened dictionary');},speakWord:id=>window.focusSpoken.push(id)});
  const field=document.querySelector('#search-input');field.value='alpha';field.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-row-speak="focus-a"]').focus();
 });
 await page.waitForFunction(()=>document.querySelector('#wordlist-results').dataset.query==='alpha');assert.equal(await page.evaluate(()=>document.activeElement?.dataset.rowSpeak),'focus-a','Queued result rendering preserves a focused speaker by word identity');await page.locator('[data-row-speak="focus-a"]').press('Enter');assert.deepEqual(await page.evaluate(()=>window.focusSpoken),['focus-a']);await page.evaluate(()=>{const field=document.querySelector('#search-input');window.focusListCleanup();window.focusListCleanup();field.value='beta';field.dispatchEvent(new Event('input',{bubbles:true}));});assert.equal(await page.evaluate(()=>window.focusQuery),'alpha','Unmounted search cannot change the query');
 assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,coverage,scenarios,checks:'collapsed initial summary, unified search and scrolling tags, A–Z/pinyin/kana filtering, grouped English senses, active level/search/POS/status, search focus, same-route initial retention, navigation/level resets, controlled/uncontrolled view state and untouched saved history; EN/KO, phone/tablet and both themes.'}));
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
