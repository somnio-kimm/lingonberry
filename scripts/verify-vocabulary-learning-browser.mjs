import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {startServer} from './dev-server.mjs';
const server=await startServer(),directory=join(tmpdir(),'lingonberry-vocabulary-learning');let browser;
try{
 browser=await chromium.launch();const page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>document.documentElement.dataset.catalogState==='ready');await mkdir(directory,{recursive:true});let checks=0;
 for(const language of ['de','zh','en','ja'])for(const locale of ['en','ko'])for(const width of [390,1024])for(const theme of ['light','dark'])for(const mode of ['vocabinput','vocabmeaning']){
  await page.setViewportSize({width,height:1000});
  await page.evaluate(async({language,locale,theme,mode})=>{
   window.learningCleanup?.();window.learningApp?.stop();localStorage.clear();
   const {presentationDefinitions}=await import('/js/presentation/index.js'),{createPresentation}=await presentationDefinitions[language].load(),definition=presentationDefinitions[language],host=document.querySelector('main');host.parentElement.id=definition.layout.root;host.id=definition.layout.main;document.querySelector('nav').id=definition.layout.tabs;for(const id of ['style-de','style-zh'])document.getElementById(id).disabled=id!==definition.style;document.documentElement.dataset.theme=theme;
   const data={de:[['Auto','das','car','자동차','Das Auto ist neu.'],['Haus','das','house','집','Das Haus ist neu.'],['Buch','das','book','책','Das Buch ist neu.']],zh:[['车','','car','자동차','我坐车去。','chē'],['书','','book','책','我看书。','shū'],['水','','water','물','我喝水。','shuǐ']],ja:[['車','','car','자동차','車で行きます。','くるま'],['本','','book','책','本を読みます。','ほん'],['水','','water','물','水を飲みます。','みず']],en:[['car','','car','자동차','We go by car.'],['book','','book','책','Read a book.'],['house','','house','집','This house is new.']]};
   const entries=data[language].map(([word,article,en,ko,sentence,pronunciation],i)=>({id:'qa'+i,word,article:article||undefined,partOfSpeech:'noun',pronunciation,level:language==='de'?'A1':language==='zh'?'1':language==='ja'?'N5':'IELTS 1.0–3.5',meaning:locale==='ko'?ko+' (표시하지 않을 메모); '+ko+'의 다른 뜻':en+' (usage note); another meaning of '+en,wordInputPrompt:language==='en'&&locale==='en'?['road vehicle; automobile','printed volume; publication','dwelling; residential building'][i]:undefined,example:{text:sentence,focus:{text:sentence.slice(sentence.toLowerCase().indexOf(word.toLowerCase()),sentence.toLowerCase().indexOf(word.toLowerCase())+word.length)},translation:locale==='ko'?ko+'를 사용하는 문장입니다.':'A sentence about a '+en+'.'}}));
   let app,cleanup,currentRoute=mode;const refresh=()=>{cleanup?.();cleanup=app.render(currentRoute,host);};const navigate=route=>{currentRoute=route;refresh();};app=createPresentation({language,navigate,refresh,onPreferences(){}});app.setStudy({targetLanguage:language,explanationLanguage:locale,studyVersion:'1.0.0',reviewInvalidations:entries.map(row=>({id:row.id,minimumVersion:'1.0.0'})),entries});app.setPreferences({theme,uiLanguage:locale,hapticEnabled:false,soundEnabled:false});window.learningApp=app;window.learningRoute=navigate;window.learningCleanup=()=>cleanup?.();window.learningEntries=entries;refresh();
  },{language,locale,theme,mode});
  await page.locator('[data-question-word],[data-question-id]').first().waitFor();
  const target=await page.evaluate(()=>document.querySelector('[data-question-word]')?.dataset.questionWord||document.querySelector('[data-question-id]').dataset.questionId.split(':')[0]);
  assert.equal(await page.locator('[data-vocab-result],#vocab-listen').count(),0);
  if(mode==='vocabinput'){
   const prompt=await page.locator('.vocab-prompt').innerText();assert.ok(prompt.includes(', '));assert.doesNotMatch(prompt,/\(|（/u);
   assert.equal(await page.locator('.study-hint').evaluate(node=>node.open),false);assert.equal(await page.locator('#vocab-listen').count(),0);
   const field=page.locator('#vocab-answer');await field.fill('attempt');await page.locator('.study-hint summary').click();assert.equal(await field.inputValue(),'attempt');assert.equal(await page.locator('.study-hint button').count(),0);
   assert.equal(await page.locator('.study-hint').count(),1);assert.ok(await page.locator('.vocab-context-hint .cloze-blank').isVisible());
   const answer=await page.evaluate(id=>{const row=window.learningEntries.find(row=>row.id===id);return row.article?row.article+' '+row.word:row.word;},target);await field.fill(theme==='light'?answer:'wrong answer');await page.locator('#vocab-submit').click();
  }else{
   assert.ok((await page.locator('[data-vocab-option]').allTextContents()).every(text=>text.includes(', ')&&!/[（(]/u.test(text)));
   const options=page.locator('[data-vocab-option],[data-option]');const attribute=await options.first().getAttribute('data-vocab-option')!==null?'data-vocab-option':'data-option';await page.locator(theme==='light'?`[${attribute}="${target}"]`:`[${attribute}]:not([${attribute}="${target}"])`).first().click();
  }
  const sheet=page.locator('[data-vocab-result] .detail-sheet'),wordButton=page.locator('[data-open-vocab-word]');
  assert.equal(await sheet.count(),0,'Checking leaves the graded question visible');
  assert.equal(await page.locator('#vocab-listen').count(),mode==='vocabinput'?1:0);
  if(theme==='dark'){
   const wrong=page.locator(mode==='vocabinput'?'.vocab-wrong':'.vocab-choice.wrong');
   assert.equal(await wrong.evaluate(node=>getComputedStyle(node).textDecorationLine),'none','A red mistake has no strike-through');
  }
  assert.ok(await page.locator('[data-vocab-next-slot] #vocab-next').isVisible());
  await wordButton.click();
  await sheet.waitFor();
  assert.equal(await sheet.locator(':scope > .status-btns:last-child button').count(),3,'The three study-status buttons are last, below meanings and quiz actions');
  const displayedMeaning=await sheet.locator('.study-sheet-meaning').innerText();
  assert.equal(displayedMeaning.split('\n').length,1,'Unlabelled alternatives for one sense stay together');
  assert.match(displayedMeaning,/^1\. /u);
  assert.ok(displayedMeaning.includes(', '));
  assert.doesNotMatch(displayedMeaning,/\(|（|usage note|표시하지 않을 메모/u);
  assert.equal(await sheet.locator('.study-dictionary-sense > .study-sheet-meaning + .study-examples [data-example]').count(),1);
  assert.equal(await sheet.locator('.study-status-title').count(),0);
  const close=sheet.locator('[data-close]'),lastStatus=sheet.locator('.status-btns button').last();
  assert.ok(await close.evaluate(node=>document.activeElement===node));
  await close.press('Shift+Tab');
  assert.ok(await lastStatus.evaluate(node=>document.activeElement===node));
  await lastStatus.press('Tab');
  assert.ok(await close.evaluate(node=>document.activeElement===node));
  assert.ok(await sheet.locator('#vocab-next').isVisible());
  assert.equal(await page.locator('#vocab-answer').count(),0);
  assert.ok(await page.locator('body').evaluate(node=>node.scrollWidth<=innerWidth));
  if(theme==='dark'){
   const learningStatus=sheet.locator('.status-btns button').nth(1);
   await learningStatus.click();
   assert.match(await learningStatus.getAttribute('class'),/\bactive\b/);
   await page.locator('[data-close-vocab-result]').click();
   assert.equal(await page.locator('[data-vocab-result]').isVisible(),false);
   await page.locator('[data-vocab-next-slot] #vocab-next').waitFor();
   await page.evaluate(()=>window.learningRoute('wrong'));await page.locator('#retest-filtered').waitFor();await page.locator('#retest-filtered').click();
   if(mode==='vocabinput'){await page.locator('#vocab-answer').fill('second wrong attempt');await page.locator('#vocab-submit').click();}else await page.locator('[data-vocab-option],[data-option]').first().click();
   await wordButton.click();await sheet.waitFor();assert.equal(await sheet.locator('.study-examples [data-example]').count(),1,'A saved retest opens the dictionary too');
  }
  if(theme==='light'){
   await page.keyboard.press('Escape');
   await page.locator('[data-vocab-next-slot] #vocab-next').waitFor();
   assert.ok(await wordButton.evaluate(node=>node===document.activeElement),'Dismissal restores focus to the checked word');
  }
  if(width===390&&locale==='ko'&&theme==='dark')await page.screenshot({path:join(directory,`${language}-${theme}-${mode}.png`),fullPage:true});checks++;
 }
 assert.deepEqual(errors,[]);console.log(`Passed ${checks} vocabulary hint/result scenarios across all four languages, EN/KO, phone/tablet, light/dark and correct/incorrect answers.`);
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
