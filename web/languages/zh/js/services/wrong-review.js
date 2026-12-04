import {findSentenceTarget,clozeSentenceTarget,practiceSentences} from './sentence-focus.js';
import {shuffle} from '../../../../js/shared/random.js';
import { LISTENING_MODES, validListeningQuestion, canPlayBareChineseWord } from './listening-tests.js';
import {hasLeakedVocabularyPrompt} from '../../../../js/shared/vocabulary.js';
import { validVocabularyQuestion } from './vocabulary-tests.js';
import { Pinyin } from './pinyin.js';
export const REVIEW_MODES=['pinyin','tone','cloze','scramble','vocabinput','vocabmeaning',...LISTENING_MODES];
export function snapshotQuestion(mode,word,sentence=null){
 const {id,hanzi,hskLevel,syllables,alternateSyllables,meaningEn,meaningKo,partOfSpeech,studyMeaning,studyExplanationLanguage}=word;
 return {mode,word:{id,hanzi,hskLevel,syllables,alternateSyllables,meaningEn,meaningKo,partOfSpeech,studyMeaning,studyExplanationLanguage},sentence:sentence?{...sentence}:null,blankStart:mode==='cloze'?findSentenceTarget(sentence,hanzi)?.start??-1:null};
}
function resolveClozeSnapshot(question){
 const {sentence,word}=question,target=word.hanzi,focus=clozeSentenceTarget(sentence,target);
 const start=Object.hasOwn(question,'blankStart')?question.blankStart:focus?.start;
 const valid=typeof target==='string'&&typeof sentence?.hanzi==='string'&&Number.isInteger(start)&&start>=0&&sentence.hanzi.slice(start,start+target.length)===target;
 // An old incorrectly targeted question remains readable, but cannot silently change on retest.
 const retestEligible=!!(valid&&focus&&sentence.practiceEligible!==false&&sentence.clozeEligible!==false&&(sentence.focus===undefined||focus?.start===start));
 return {...question,retestEligible,...(retestEligible?{blankStart:start,sentence:{...sentence,focus:{start,text:target}}}:{})};
}
function preserveSentenceEligibility(question){
 return question.sentence?.practiceEligible===false?{...question,retestEligible:false}:question;
}
export function resolveWrongQuestion(record,words){
 if(!REVIEW_MODES.includes(record.mode))return null;
 const live=words.find(w=>w.id===record.wordId)||(!record.wordId?words.find(w=>w.hanzi===record.wordHanzi):null);
 if(LISTENING_MODES.includes(record.mode)){
  if(!validListeningQuestion(record.question))return null;
  const question=preserveSentenceEligibility({...record.question,word:{...live,...record.question.word},reconstructed:false});
  return record.mode==='listenword'&&!canPlayBareChineseWord(question.word,words)?{...question,retestEligible:false}:question;
 }
 if(['vocabinput','vocabmeaning'].includes(record.mode)){
  if(!validVocabularyQuestion(record.question))return null;
  const question={...record.question,word:{...live,...record.question.word},reconstructed:false};
  return hasLeakedVocabularyPrompt(question)?{...question,retestEligible:false}:question;
 }
 if(record.question?.word?.syllables?.length){const q=record.question,resolved={...q,word:{...live,...q.word},reconstructed:false};return record.mode==='cloze'?resolveClozeSnapshot(resolved):preserveSentenceEligibility(resolved);}
 if(!live)return null;
 if(record.mode==='pinyin'||record.mode==='tone')return {mode:record.mode,word:live,sentence:null,reconstructed:true};
 const candidates=practiceSentences(live,{cloze:record.mode==='cloze'});
 const sentence=record.mode==='scramble'?candidates.find(s=>s.hanzi===record.correctAnswer):candidates.find(s=>findSentenceTarget(s,live.hanzi));
 if(!sentence)return null;
 return {...snapshotQuestion(record.mode,live,sentence),reconstructed:true,originalMissing:record.mode==='cloze'};
}
export function expectedSyllables(record,word){
 if(record.mode!=='pinyin')return word?.syllables||[];
 return [word?.syllables,...(word?.alternateSyllables||[])].filter(Array.isArray).find(syls=>Pinyin.compare(String(record.correctAnswer||''),{syllables:syls}))||word?.syllables||[];
}
export function syllableMistakes(record,word){
 if(Array.isArray(record.wrongParts))return record.wrongParts;
 if(!word?.syllables?.length)return [];
 const actual=String(record.userAnswer||'').trim().split(/\s+/u),expected=String(record.correctAnswer||'').trim().split(/\s+/u);
 return expectedSyllables(record,word).flatMap((s,i)=>{
  const answer=actual[i]||'',target=expected[i]||Pinyin.marked(s.base,s.tone);
  const correct=record.mode==='pinyin'?Pinyin.compare(answer,{syllables:[s]}):answer.normalize('NFC')===target.normalize('NFC');
  return correct?[]:[{index:i,hanzi:s.hanzi,actual:Pinyin.convertLive(answer),expected:Pinyin.convertLive(target)}];
 });
}
export function characterDifferences(expected,actual){
 const correct=[...String(expected||'')],given=[...String(actual||'')],positions=[];
 for(let i=0;i<Math.max(correct.length,given.length);i++)if(correct[i]!==given[i])positions.push(i);
 return {expected:correct,actual:given,positions};
}
export function makeReviewQueue(rows,words,random=Math.random){
 const items=[],unavailable=[];
 for(const record of rows){const question=resolveWrongQuestion(record,words);if(question&&question.retestEligible!==false)items.push({recordId:record.id,mode:record.mode,question});else unavailable.push(record);}
 const ordered=shuffle(items,random);
 return {items:ordered,unavailable,index:0,results:ordered.map(()=>null)};
}

export { wrongAnswerCount } from './wrong-count.js';
