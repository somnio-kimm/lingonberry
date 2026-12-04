import {chooseClozeOptions} from './cloze-choices.js';
import {hasClozeTranslationTarget, preferAlignedCloze} from './cloze-translation.js';
import {createQuestionRotation,sentenceQuestionKey} from './question-rotation.js';
import {shuffle} from './random.js';
import {vocabularyType} from './vocabulary.js';
const letter=/[\p{L}\p{M}\p{N}]/u;
const segmenters=new Map();
function wordSegmenter(language){if(!segmenters.has(language))segmenters.set(language,new Intl.Segmenter(language,{granularity:'word'}));return segmenters.get(language);}
export function sentenceTiles(text,language){
 const segmenter=wordSegmenter(language),tiles=[];
 for(const part of segmenter.segment(text.normalize('NFC'))){
  if(part.isWordLike)tiles.push(part.segment);
  else for(const character of part.segment)if(!/\s/u.test(character))tiles.push(character);
 }
 return tiles;
}
export function joinSentenceTiles(tiles,language){
 if(['ja','zh'].includes(language))return tiles.join('');
 // German low opening quotes pair with high closing quotes; English high
 // opening quotes remain supported when that typography is used instead.
 const lowQuotes=language==='de'&&tiles.some(tile=>/[„‚]/u.test(tile));
 const closing=lowQuotes?/^[.,!?;:%)\]}»”’“‘，。]$/u:/^[.,!?;:%)\]}»”’，。]$/u;
 const opening=lowQuotes?/[([{«„‚]$/u:/[([{«“‘]$/u;
 let result='';
 for(const tile of tiles){const tight=closing.test(tile)||opening.test(result);result+=(result&&!tight?' ':'')+tile;}
 return result;
}
/** Content-scoped identity, not a package integrity hash. */
export function createSentenceQuestionId(wordId,index,text){
 let left=2166136261,right=0x9e3779b9;
 for(const character of text){const code=character.codePointAt(0);left=Math.imul(left^code,16777619);right=Math.imul(right^code,2246822519);}
 const hex=value=>(value>>>0).toString(16).padStart(8,'0');
 return wordId+':'+index+':'+hex(left)+hex(right);
}
export function findSentenceFocus(word,example,language){
 const text=example.text.normalize('NFC'),explicit=example.focus?.text;
 if(explicit){const start=example.focus.start??text.indexOf(explicit);if(example.focus.start===undefined&&text.indexOf(explicit,start+explicit.length)>=0)return null;return Number.isInteger(start)&&start>=0&&text.slice(start,start+explicit.length)===explicit?{start,text:explicit}:null;}
 const lemma=word.lemma.normalize('NFC');
 if(['ja','zh'].includes(language)){
  const matches=[...wordSegmenter(language).segment(text)].filter(part=>part.segment===lemma);
  return matches.length===1?{start:matches[0].index,text:matches[0].segment}:null;
 }
 const folded=text.toLocaleLowerCase(language),wanted=lemma.toLocaleLowerCase(language),matches=[];
 for(let start=folded.indexOf(wanted);start>=0;start=folded.indexOf(wanted,start+1)){
  const end=start+lemma.length,before=start?text[start-1]:'',after=text[end]||'';
  const koreanSuffix=language==='ko'&&/^(?:은|는|이|가|을|를|에|에서|에게|한테|께|로|으로|와|과|의|도|만|부터|까지|보다|처럼|이라도|라도|이나|나|이며|이고|이다|입니다|이었다|였다)(?=$|[^\p{L}\p{M}\p{N}])/u.test(text.slice(end));
  if(!letter.test(before)&&(!letter.test(after)||koreanSuffix))matches.push({start,text:text.slice(start,end)});
 }
 const exact=matches.filter(match=>match.text===lemma);return exact.length===1?exact[0]:matches.length===1?matches[0]:null;
}
// A second visible occurrence turns a recall question into a copying task.
export function hasVisibleClozeAnswer(text,{start,text:answer},language){
 const haystack=text.toLocaleLowerCase(language),needle=answer.toLocaleLowerCase(language);
 if(!needle)return false;
 for(let index=haystack.indexOf(needle);index>=0;index=haystack.indexOf(needle,index+1)){
  const end=index+needle.length;
  if(index<start+needle.length&&end>start)continue;
  if(['ja','zh'].includes(language)||!letter.test(haystack[index-1]||'')&&!letter.test(haystack[end]||''))return true;
 }
 return false;
}
export function hasVisibleGapAnswer({parts,answers},language){
 return answers.some(text=>parts.some(part=>hasVisibleClozeAnswer(part,{start:part.length,text},language)));
}

export function createSentenceEngine(profile){
 const prepared=new Map();
 function prepareSentencePool(mode,words,locale='en'){
  if(!['cloze','scramble'].includes(mode))return {all:()=>[],choose:()=>undefined};
  if(words.some(word=>word.referenceOnly))words=words.filter(word=>!word.referenceOnly);
  const rows=words.flatMap(word=>(word.examples||[]).flatMap((example,i)=>{
   if(example.practiceEligible===false||!example.text?.trim()||!example.studyTranslation?.trim())return [];
   const sentence=example.text.normalize('NFC'),id=word.id+':'+i+':'+locale;
   if(mode==='cloze'){
    if(example.clozeEligible===false)return [];
    const focus=findSentenceFocus(word,example,profile.id);
    if(!focus||hasVisibleClozeAnswer(sentence,focus,profile.id))return [];
    return [{mode,id,word,locale,example,sentence,focus,answer:focus.text,type:vocabularyType(word)}];
   }
   const tokens=sentenceTiles(sentence,profile.id);return tokens.length>1?[{mode,id,word,locale,example,sentence,tokens,answer:sentence}]:[];
  }));
  const groups=new Map(),wordGroups=new Map();if(mode==='cloze'){for(const row of rows){if(row.answer.toLocaleLowerCase(profile.id)===row.word.lemma.toLocaleLowerCase(profile.id))continue;if(!groups.has(row.type))groups.set(row.type,[]);groups.get(row.type).push(row);}for(const word of words){const type=vocabularyType(word);if(!wordGroups.has(type))wordGroups.set(type,[]);wordGroups.get(type).push(word);}}
  function build(row,random){
   if(mode==='scramble'){
    let pool=shuffle(row.tokens.map((_,index)=>index),random);
    if(pool.every((id,index)=>row.tokens[id]===row.tokens[index]))pool=[...pool.slice(1),pool[0]];
    return {...row,tokens:row.tokens.slice(),pool};
   }
   const literal=row.answer.toLocaleLowerCase(profile.id)===row.word.lemma.toLocaleLowerCase(profile.id);
   const group=literal?wordGroups.get(row.type):(groups.get(row.type)||[]);
   const correct={id:row.word.id,text:row.answer,meaning:row.word.studyMeaning,type:row.type};
   const options=chooseClozeOptions(correct,group,other=>{
    const word=literal?other:other.word;
    if(word.id===row.word.id||word.lemma===row.word.lemma)return;
    let answer=literal?word.lemma:other.answer;
    if(literal&&row.focus.start===0&&row.answer[0]===row.answer[0].toLocaleUpperCase(profile.id))answer=answer[0].toLocaleUpperCase(profile.id)+answer.slice(1);
    return {id:word.id,text:answer,meaning:word.studyMeaning,type:row.type};
   },random);
   return options.length>1?{...row,focus:{...row.focus},options}:null;
  }
  const makeRotation=pool=>createQuestionRotation(pool,{key:row=>sentenceQuestionKey(row.sentence,mode==='cloze'?row.answer:'')});
  const rotation=makeRotation(rows),byId=new Map(rows.map(row=>[row.id,row]));
  const candidates=rows.map(({id,sentence,answer})=>({id,sentence,answer}));
  const align=row=>hasClozeTranslationTarget(row,row.example.studyTranslation,profile.id,locale);
  let alignedRotation;
  return {
   all(random=Math.random){return rows.map(row=>build(row,random)).filter(Boolean);},
   candidates,
   hasTranslationTarget(id){const row=byId.get(id);return !!row&&align(row);},
   buildCandidate(id,random=Math.random,{typing=false}={}){const row=byId.get(id);return row&&(mode==='cloze'&&typing?row:build(row,random));},
   choose(previous,random=Math.random,{preferTranslationTarget=false}={}){
    if(mode!=='cloze'||!preferTranslationTarget)return rotation.choose(previous,random,build);
    alignedRotation??=makeRotation(preferAlignedCloze(rows,align));
    return alignedRotation.choose(previous,random,build)??rotation.choose(previous,random,build);
   },
  };
 }
 /** Cache preparation only; each draw still builds fresh answers and shuffled choices. */
 function createSentencePool(mode,words,locale='en'){
  if(!['cloze','scramble'].includes(mode))return prepareSentencePool(mode,words,locale);
  const cached=prepared.get(mode);
  if(cached?.locale===locale&&cached.words.length===words.length&&words.every((word,index)=>word===cached.words[index]))return cached.pool;
  const pool=prepareSentencePool(mode,words,locale);
  // At most one word set per mode. Arrays and their source word objects are immutable.
  prepared.set(mode,{locale,words:words.slice(),pool});return pool;
 }
 function sentenceAnswerCorrect(question,answer){
  if(question.mode==='cloze')return answer===question.word.id;
  return Array.isArray(answer)&&answer.length===question.tokens.length&&new Set(answer).size===answer.length&&answer.every((id,index)=>Number.isInteger(id)&&id>=0&&id<question.tokens.length&&question.tokens[id]===question.tokens[index]);
 }
 return {createSentencePool,clearSentencePools:()=>prepared.clear(),sentenceQuestions:(mode,words,locale)=>createSentencePool(mode,words,locale).all(),sentenceAnswerCorrect};
}

/** Project existing object-based tiles into view indices without changing their history format. */
export function projectScrambleTiles(chosen,pool,readText){
 const tiles=[...chosen,...pool];
 return {tiles,tokens:tiles.map(readText),pool:tiles.map((_,index)=>index),chosenTokens:chosen.map((_,index)=>index)};
}
