import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {BUG_REPORT_FORM} from '../web/js/shared/bug-report.js';
import {startServer} from './dev-server.mjs';

const server=await startServer(),origin=`http://127.0.0.1:${server.address().port}`;
const destination=new URL(BUG_REPORT_FORM);
const shell=(await readFile(new URL('../web/index.html',import.meta.url),'utf8'))
 .replace('<script type="module" src="js/app.js"></script>','');
const fixture=origin+'/report-fixture.html';
let browser;
try{
 browser=await chromium.launch();
 let checks=0;
 for(const width of [360,1024])for(const theme of ['light','dark'])for(const locale of ['en','ko']){
  const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block'});
  await context.route(fixture,route=>route.fulfill({contentType:'text/html',body:shell}));
  const requests=[];
  await context.route(url=>url.origin===destination.origin&&url.pathname===destination.pathname,async route=>{
   requests.push(new URL(route.request().url()));
   await route.fulfill({contentType:'text/html',body:'<!doctype html><title>Test report form</title>'});
  });
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));

  async function mount(){
   await page.goto(fixture);
   await page.evaluate(async({theme,locale})=>{
    const [{renderSettings},{interfaceText}]=await Promise.all([
     import('/js/shared/settings-view.js'),import('/js/shared/interface-text.js'),
    ]);
    document.documentElement.dataset.theme=theme;
    window.Capacitor={isNativePlatform:()=>true,Plugins:{StudyDiagnostics:{getInfo:async()=>({
     appVersion:'1.0.2',appBuild:'test-build',os:'iOS',osVersion:'27.2',model:'Synthetic device',
    })}}};
    renderSettings(document.querySelector('main'),{
     values:{theme,uiLanguage:locale},labels:interfaceText(locale),haptic(){},
     reportContext:()=>({app:'Lingonberry',studyLanguage:'ja',studyLevel:'N5'}),
     selection:{targets:[],explanations:[]},
    });
   },{theme,locale});
  }

  const dialog=page.getByRole('dialog');
  async function review(){
   await page.locator('#set-bug-send').click();
   await dialog.waitFor();
   assert.equal(await page.locator('#report-blank').evaluate(node=>node===document.activeElement),true);
   assert.equal(await dialog.evaluate(node=>{
    const {top,bottom,left,right}=node.getBoundingClientRect();
    return top>=0&&left>=0&&bottom<=innerHeight&&right<=innerWidth;
   }),true);
   assert.equal(await dialog.locator('button').evaluateAll(buttons=>buttons.every(button=>button.getBoundingClientRect().height>=44)),true);
   return dialog.locator('.report-diagnostics').textContent();
  }

  await mount();
  for(const [button,file,title] of [
   ['#set-privacy','privacy',locale==='ko'?'개인정보 처리방침':'Privacy Policy'],
   ['#set-help','support',locale==='ko'?'도움말 및 지원':'Help and Support'],
  ]){
   await page.locator(button).click();
   const document=page.getByRole('dialog',{name:title});
   const frame=document.frameLocator('iframe');
   await frame.locator(`#${locale} h1`).waitFor();
   assert.equal(await document.locator('iframe').getAttribute('src'),`./${file}.html#${locale}`);
   assert.ok(await document.evaluate(node=>node.getBoundingClientRect().height<=innerHeight));
   if(file==='support'){
    const contact=new URL(await frame.locator('#contact + p a').getAttribute('href'));
    assert.equal(contact.origin+contact.pathname,BUG_REPORT_FORM);
    assert.equal(contact.searchParams.get('hl'),'en');
   }
   await document.getByRole('button',{name:locale==='ko'?'닫기':'Close'}).click();
   await document.waitFor({state:'hidden'});
   assert.equal(await page.locator(button).evaluate(node=>node===window.document.activeElement),true);
  }
  const first=await review();
  assert.match(first,/Device model: Synthetic device/);
  assert.match(first,/Study language: ja/);
  assert.equal(requests.length,0);
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.activeElement.id==='set-bug-send');
  assert.equal(requests.length,0);

  const details=await review();
  const openedWith=page.waitForURL(url=>url.origin===destination.origin);
  await page.locator('#report-include').click();
  await openedWith;
  assert.equal(requests.length,1);
  assert.equal(requests[0].searchParams.get('entry.758401732'),`What happened?\n\n\nApp and device diagnostics\n${details}`);
  assert.deepEqual([...requests[0].searchParams.keys()],['hl','usp','entry.758401732']);

  await mount();
  await review();
  const openedBlank=page.waitForURL(url=>url.origin===destination.origin);
  await page.locator('#report-blank').click();
  await openedBlank;
  assert.equal(requests.length,2);
  assert.deepEqual([...requests[1].searchParams],[['hl','en']]);
  assert.deepEqual(errors,[]);
  await context.close();
  checks++;
 }
 console.log(`Passed ${checks} Settings scenarios: bundled privacy/support pages, focus, bug report preview, reviewed prefill and blank form.`);
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
