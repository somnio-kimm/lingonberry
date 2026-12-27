import assert from 'node:assert/strict';

/** Wait for the public settled-result marker; result rendering may be coalesced. */
export async function searchWordList(page,value){
 const input=page.locator('#search-input');await input.fill(value);
 await page.waitForFunction(query=>document.querySelector('#wordlist-results')?.dataset.query===query,value);
 return input;
}

/** Verify that the shared search and filters stay visible and focus preserves list position. */
export async function verifyPinnedSearch(page,field){
 assert.equal(await page.locator('#header button:not(#back-btn)').count(),0);
 const previousQuery=await field.inputValue();
 const scrollProbe=await field.evaluateHandle(input=>{
  const spacer=document.createElement('div');
  spacer.style.height='150vh';
  input.closest('.study-search-dock').parentElement.append(spacer);
  const scroller=document.querySelector('main#main')||document.scrollingElement;
  scroller.scrollTop=320;
  return spacer;
 });
 const readPosition=()=>field.evaluate(input=>{
  const scroller=document.querySelector('main#main')||document.scrollingElement;
  const header=document.querySelector('#header').getBoundingClientRect();
  const field=input.getBoundingClientRect();
  const filter=input.closest('.study-search-dock').querySelector('summary').getBoundingClientRect();
  return {offset:scroller.scrollTop,fieldTop:field.top,fieldBottom:field.bottom,
   visible:field.top>=header.bottom && filter.top>=field.bottom && filter.bottom<=innerHeight,
   focused:document.activeElement===input};
 });
 try{
  const before=await readPosition();
  assert.ok(before.offset>=300 && before.visible,JSON.stringify(before));
  await field.click();
  const after=await readPosition();
  assert.ok(after.focused && after.visible,JSON.stringify(after));
  assert.ok(Math.abs(after.offset-before.offset)<.5 && Math.abs(after.fieldTop-before.fieldTop)<.5,
   JSON.stringify({before,after}));
  assert.equal(await field.inputValue(),previousQuery);
 }finally{
  await scrollProbe.evaluate(node=>node.remove());
  await scrollProbe.dispose();
 }
}
