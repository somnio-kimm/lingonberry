import {readChineseUsages,selectChineseUsageExamples} from './chinese-usage-examples.js';
import {readWordSenses} from './headwords.js';
import {findSentenceFocus} from './lexicon-sentences.js';
import {meaningDisplayLines} from './meaning-display.js';
import {reviewedExampleMeanings} from './reviewed-example-links.js';
/** Choose display content without promoting reference material into scored exercises. */
function displayExample(example,word,language){
 return example&&language==='en'&&word.studyExplanationLanguage==='en'?{...example,studyTranslation:undefined}:example;
}

export function selectWordExample(word,language){
 const display=example=>displayExample(example,word,language);
 const primary=wordDisplayExamples(word);
 const reviewed=primary.find(example=>example.studyTranslation?.trim())||primary[0];
 if(reviewed)return display(reviewed);
 const candidates=(word.referenceExamples||[]).filter(example=>example.text?.trim()).map(example=>({...example,studyTranslation:word.studyExplanationLanguage==='en'?example.sourceEnglishTranslation:undefined}));
 const rank=example=>(findSentenceFocus(word,example,language)?2:0)+(example.studyTranslation?.trim()?1:0);
 return display(candidates.reduce((best,example)=>!best||rank(example)>rank(best)?example:best,undefined));
}

function wordDisplayExamples(word){
 return (word.examples||word.sentences||[]).map(example=>example.text?example:{...example,text:example.de||example.hanzi}).filter(example=>example.text?.trim());
}

function meaningLinesForSense(sense,language,value){
 if(sense.exampleMeaningIndexes)return sense.studyMeanings;
 const usages=language==='zh'?readChineseUsages(sense):[];
 if(usages.length)return usages.flatMap(({word:usage})=>meaningDisplayLines(usage.studyMeaning,usage));
 return meaningDisplayLines(sense.studyMeaning??value,sense);
}

export function readDictionaryMeaningRows(word,language,value=word.studyMeaning){
 const senses=readWordSenses(word),rows=new Map();
 const distinctReadings=language==='zh'&&new Set(senses.map(sense=>sense.pronunciation).filter(Boolean)).size>1;
 for(const sense of senses){
  for(const meaning of meaningLinesForSense(sense,language,value)){
   if(!rows.has(meaning))rows.set(meaning,{meaning,readings:[]});
   const list=rows.get(meaning).readings;
   if(distinctReadings&&sense.pronunciation&&!list.includes(sense.pronunciation))list.push(sense.pronunciation);
  }
 }
 return [...rows.values()];
}

export function readDictionaryMeanings(word,language,value=word.studyMeaning){
 return readDictionaryMeaningRows(word,language,value).map(row=>row.meaning);
}

/** Use one attested example per recorded sense or explicitly matched usage. */
export function selectSenseExamples(word,language,value=word.studyMeaning){
 const rows=readWordSenses(word).flatMap(sense=>{
  const examples=wordDisplayExamples(sense);
  if(sense.exampleMeaningIndexes)return examples.map((example,index)=>({
   word:sense,example:displayExample(example,sense,language),meaningIndex:sense.exampleMeaningIndexes[index],
  }));
  const legacyExamples=language==='zh'||language==='de'?examples:[];
  const usages=language==='zh'?selectChineseUsageExamples(sense,legacyExamples):[];
  if(usages.length)return usages;
  // Older packages have examples without sense labels. Retain their contexts without guessing the usage.
  if(legacyExamples.length){
   const links=reviewedExampleMeanings(sense,legacyExamples.length);
   return legacyExamples.map((example,index)=>({word:sense,example,meaningIndex:links[index]}));
  }
  return [{word:sense,example:selectWordExample(sense,language)}];
 });
 const meanings=readDictionaryMeanings(word,language,value);
 if(!meanings.length)return rows;
 const numbers=new Map(meanings.map((meaning,index)=>[meaning,index+1]));
 return rows.map(row=>{
  const lines=row.word.exampleMeaningIndexes?row.word.studyMeanings:meaningDisplayLines(row.word.studyMeaning??value,row.word);
  // An example owned by a record with several unlabelled meanings has no reliable match.
  const meaning=lines.length===1?lines[0]:lines[row.meaningIndex-1];
  const number=numbers.get(meaning);
  return number?{...row,number}:row;
 });
}
