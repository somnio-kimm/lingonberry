import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startServer} from './dev-server.mjs';
const server=await startServer();let browser,checks=0;
try{
 browser=await chromium.launch({headless:true});const page=await browser.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 for(const locale of ['en','ko'])for(const width of [390,1024])for(const theme of ['light','dark'])for(const reading of [false,true]){
  await page.setViewportSize({width,height:900});await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.waitForFunction(()=>document.documentElement.dataset.catalogState==='ready'&&document.querySelector('main').dataset.viewState==='ready');
  await page.evaluate(async({locale,theme,reading})=>{
   localStorage.clear();document.documentElement.dataset.theme=theme;
   for(const code of ['de','zh'])document.getElementById('style-'+code).disabled=code!=='zh';
   const {Store}=await import('/languages/zh/js/services/store.js');Store.clozeShowPinyin=reading;
   const {createPresentation}=await import('/js/presentation/chinese.js');
   const host=document.createElement('section');document.querySelector('main').replaceChildren(host);
   let app,cleanup=()=>{};const navigate=route=>{cleanup();cleanup=app.render(route,host)||(()=>{});};app=createPresentation({navigate});
   app.setPreferences({uiLanguage:locale,hapticEnabled:false});
   // Independently written repeated-word fixture, not an unpublished corpus sample.
   app.setStudy({targetLanguage:'zh',explanationLanguage:locale,studyVersion:'1.0.0',entries:[
    {id:'focus-book',word:'书',partOfSpeech:'Noun',level:'1',pronunciation:'shū',meaning:locale==='en'?'book':'책',
     example:{text:'他看书，我读书。',pronunciation:'ta1 kan4 shu1 wo3 du2 shu1',translation:locale==='en'?'He reads a book; I read a book.':'그는 책을 읽고 나도 책을 읽는다.',focus:{start:6,text:'书'}},
     additionalExamples:[{text:'他在读书。',pronunciation:'ta1 zai4 du2 shu1',translation:locale==='en'?'He is reading a book.':'그는 책을 읽고 있다.',focus:{start:3,text:'书'}}]},
    {id:'focus-water',word:'水',partOfSpeech:'Noun',level:'1',pronunciation:'shuǐ',meaning:locale==='en'?'water':'물'},
   ]});window.focusTestNavigate=navigate;window.focusTestStore=Store;navigate('cloze');
   window.showHeteronymCards=()=>{
    const meaning=(en,ko)=>locale==='en'?en:ko;
    app.setStudy({targetLanguage:'zh',explanationLanguage:locale,studyVersion:'1.0.0',entries:[
     {id:'empty',word:'空',partOfSpeech:'Adjective',level:'1',pronunciation:'kōng',meaning:meaning('empty','비어 있다'),
      example:{text:'房间是空的。',pronunciation:'fang2 jian1 shi4 kong1 de5',translation:meaning('The room is empty.','방이 비어 있다.')}},
     {id:'free-time',word:'空',partOfSpeech:'Noun',level:'1',pronunciation:'kòng',meaning:meaning('free time','여유 시간'),
      example:{text:'我今天没空。',pronunciation:'wo3 jin1 tian1 mei2 kong4',translation:meaning('I have no free time today.','오늘은 시간이 없다.')}},
    ]});
    navigate('wordlist');
   };
   window.readWithoutAnnotations=node=>{const copy=node.cloneNode(true);copy.querySelectorAll('rt').forEach(rt=>rt.remove());return copy.textContent;};
   window.readBefore=node=>{const range=document.createRange();range.selectNodeContents(node.parentNode.closest('.cloze-sentence,.wrong-question'));range.setEndBefore(node);const host=document.createElement('div');host.append(range.cloneContents());return window.readWithoutAnnotations(host);};
  },{locale,theme,reading});
  assert.equal(await page.locator('.cloze-sentence').evaluate(node=>window.readWithoutAnnotations(node)),'他在读______。');
  await page.locator('[data-cloze-option="水"]').click();
  assert.equal(await page.locator('.cloze-sentence .cloze-answer').evaluate(node=>window.readBefore(node)),'他在读');
  const saved=await page.evaluate(()=>window.focusTestStore.wrongAnswers[0]);assert.equal(saved.question.blankStart,3);assert.equal(saved.question.sentence.focus.start,3);
  await page.evaluate(()=>window.focusTestNavigate('wrong'));
  await page.locator('#retest-filtered:not([disabled])').waitFor();
  assert.equal(await page.locator('.wrong-test-blank').evaluate(node=>window.readBefore(node)),'他在读');
  await page.locator('#retest-filtered').click();
  assert.equal(await page.locator('#retest-question .cloze-sentence').evaluate(node=>window.readWithoutAnnotations(node)),'他在读______。');
  const history=await page.evaluate(()=>{
   const Store=window.focusTestStore,old=structuredClone(Store.wrongAnswers[0]);
   old.question.sentence=Store.words.find(word=>word.id==='focus-book').sentences[0];old.question.blankStart=6;
   Store.addWrong({...old,id:undefined});const before=localStorage.getItem('learn-language.zh.wrong');window.focusTestNavigate('wrong');return before;
  });
  await page.locator('#retest-filtered:not([disabled])').waitFor();
  assert.equal(await page.locator('.wrong-item').count(),2);
  assert.match(await page.locator('#retest-filtered').innerText(),/\(1\)/);
  const positions=await page.locator('.wrong-test-blank').evaluateAll(nodes=>nodes.map(node=>window.readBefore(node)));
  assert.deepEqual(positions,['他看书，我读','他在读']);
  assert.equal(await page.evaluate(()=>localStorage.getItem('learn-language.zh.wrong')),history);
  await page.evaluate(()=>window.showHeteronymCards());
  const row=page.locator('.wl-row[data-sense-count="2"]');
  await row.waitFor();
  assert.deepEqual(await row.locator('.study-sense-reading').allTextContents(),['kōng','kòng']);
  assert.equal(await row.locator('[data-row-speak]').isDisabled(),true);
  await row.locator('.wl-main').click();
  assert.deepEqual(await page.locator('.detail-sheet .study-sense-reading').allTextContents(),['kōng','kòng']);
  assert.equal(await page.locator('.detail-sheet [data-speak]').isDisabled(),true);
  await page.locator('.detail-sheet [data-close]').click();
  await page.evaluate(()=>window.focusTestNavigate('flashcard'));
  await page.locator('[data-flip]').click();
  assert.deepEqual(await page.locator('.flashcard-back .study-sense-reading').allTextContents(),['kōng','kòng']);
  if(process.env.LINGONBERRY_REVIEW_SCREENSHOT&&locale==='ko'&&width===390&&theme==='dark'&&reading){
   await page.screenshot({path:process.env.LINGONBERRY_REVIEW_SCREENSHOT,animations:'disabled'});
  }
  checks++;
 }
 assert.deepEqual(errors,[]);console.log(`Passed ${checks} Chinese Cloze target checks: EN/KO, phone/tablet, light/dark, reading off/on, feedback, Review and retest, and heteronym labels on all three study surfaces.`);
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
