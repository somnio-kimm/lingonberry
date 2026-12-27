import {chooseMeaningDistractors,readChoiceInitial,readChoiceOpening} from './meaning-distractors.js';
import {shuffle} from './random.js';
export {shuffle} from './random.js';
import {collocationQuestions,collocationAnswerCorrect} from './collocations.js';
import {readVocabularyWord as vocabularyWord,normalizeVocabularySpelling as normalize,normalizeVocabularyAnswer,collectVocabularySpellings as spellings} from './vocabulary-spellings.js';
export {vocabularyWord,normalize};
// Vocabulary-only questions: no external definitions or sentence text is added.
export const VOCABULARY_MODES = Object.freeze(['vocabinput','vocabmeaning']);
export const vocabularyGlossKey = value => normalize(value).toLocaleLowerCase().replace(/^to\s+/u, '').replace(/[.!。]+$/u, '');
const glossText=value=>String(value??'').split(/[\r\n]+/u).map(normalize).filter(Boolean).join('\n');
const glossKeys = text => [...new Set(text.split(/[;；\n]/u).map(vocabularyGlossKey).filter(Boolean))];
const wordCharacter=/[\p{L}\p{M}\p{N}]/u;
const cjk=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

function containsVocabularySpelling(value,answers){
 const prompt=normalizeVocabularyAnswer(value).toLowerCase();
 return answers.some(answer=>{
  const text=normalizeVocabularyAnswer(answer).toLowerCase();
  if(!text)return false;
  const unsegmented=cjk.test(text);
  for(let start=prompt.indexOf(text);start>=0;start=prompt.indexOf(text,start+1)){
   const end=start+text.length;
   if(unsegmented||!wordCharacter.test(prompt[start-1]??'')&&!wordCharacter.test(prompt[end]??''))return true;
  }
  return false;
 });
}
/** Scored cues and choices must not show the target spelling. */
export function hasLeakedVocabularyPrompt(question){
 if(!question?.word||question.collocationId)return false;
 const spellingsOfWord=spellings(question.word);
 if(question.mode==='vocabinput')return containsVocabularySpelling(question.prompt,[...spellingsOfWord,...(question.acceptedAnswers??[])]);
 return question.mode==='vocabmeaning'&&(question.options??[]).some(option=>containsVocabularySpelling(option.text,spellingsOfWord));
}
function quizChoiceText(word,text){
 return containsVocabularySpelling(text,spellings(word))?glossText(word.wordInputPrompt)||text:text;
}
// Conservative keys for wrong-choice exclusion only; displayed/graded senses stay exact.
function collectChoiceGlossKeys(text) {
 let unqualified=text,previous;
 do{previous=unqualified;unqualified=unqualified.replace(/\([^()]*\)|（[^（）]*）/gu,'');}while(unqualified!==previous);
 return [...new Set([...glossKeys(text),...glossKeys(unqualified)])];
}
export function vocabularyType(word) {
  if (word.pos) return word.pos === 'functional' ? word.subtype || '' : word.pos;
  const aliases = { n: 'noun', v: 'verb', a: 'adjective', d: 'adverb', q: 'classifier', m: 'numeral', r: 'pronoun', p: 'preposition', c: 'conjunction', u: 'particle', phrase: 'expression', idiom: 'expression' };
  return [...new Set(String(word.partOfSpeech || '').split(/\s*\/\s*/u).map(s => {
    const key = normalize(s).toLowerCase(); return aliases[key] || key;
  }).filter(Boolean))].sort().join('/');
}
export function vocabularyMeaning(word, locale) {
  if (typeof word.studyMeaning === 'string') return glossText(word.studyMeaning);
  const value = locale === 'ko' ? word.meaning_ko ?? word.meaningKo : word.meaning_en ?? word.meaningEn;
  return glossText(Array.isArray(value) ? value.join('; ') : value);
}
/** Shared pool algorithm; input spelling and grading are language policies. */
export function createVocabularyEngine({inputAnswer=vocabularyWord,inputAnswers=word=>[inputAnswer(word)],gradeInput=(question,input)=>
  (question.acceptedAnswers||[question.answer]).some(answer=>normalize(input)===normalize(answer))}={}) {
 const meaningIndexes = new WeakMap();
 function indexMeanings(inventory,locale) {
  let locales=meaningIndexes.get(inventory);
  if(!locales){locales=new Map();meaningIndexes.set(inventory,locales);}
  if(!locales.has(locale)){
   const index=new Map();
   for(const word of inventory){
    const text=vocabularyMeaning(word,locale),choice=quizChoiceText(word,text);
    const keys=collectChoiceGlossKeys(choice===text?text:text+'\n'+choice);
    for(const spelling of spellings(word)){
     if(!index.has(spelling))index.set(spelling,new Set());
     for(const key of keys)index.get(spelling).add(key);
    }
   }
   locales.set(locale,index);
  }
  return locales.get(locale);
 }
// Package inventories are immutable arrays; replacing a package replaces its cache key.
// Filters apply to `words`. `meaningWords` only prevents other known meanings becoming wrong choices.
function createVocabularyPool(mode, words, locale = 'en', category='vocabulary', {meaningWords=words}={}) {
  if(words.some(word=>word.referenceOnly))words=words.filter(word=>!word.referenceOnly);
  if(category==='collocations'){const questions=collocationQuestions(mode,words,words.find(word=>word.studyExplanationLanguage)?.studyExplanationLanguage||locale);return {all:()=>questions,choose(excludeId,random=Math.random){const pool=questions.length>1?questions.filter(q=>q.id!==excludeId):questions;const q=pool[Math.floor(random()*pool.length)];return q?.options?{...q,options:shuffle(q.options,random)}:q;}};}
  locale = words.find(word => word.studyExplanationLanguage)?.studyExplanationLanguage || locale;
  if (!VOCABULARY_MODES.includes(mode) || !/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(locale)) return {all:()=>[],choose:()=>undefined};
  const rows = words.map(word => {
    const meaning = vocabularyMeaning(word,locale), type = vocabularyType(word);
    const text = mode==='vocabmeaning'?quizChoiceText(word,meaning):meaning;
    const keys = glossKeys(meaning);
    return { word, text, type, keys, choiceKeys:mode==='vocabmeaning'?collectChoiceGlossKeys(text===meaning?text:meaning+'\n'+text):keys, signature: keys.slice().sort().join('\u0001'),choiceInitial:mode==='vocabmeaning'?readChoiceInitial(text):'',choiceOpening:mode==='vocabmeaning'?readChoiceOpening(text):'',spellingKeys:mode==='vocabmeaning'?spellings(word):[] };
  }).filter(row => row.word.id && vocabularyWord(row.word) && row.text && row.type);
  const groups = new Map(), synonyms = new Map();
  const meanings=mode==='vocabmeaning'?indexMeanings(meaningWords,locale):null;
  for (const row of rows) {
    const synonymKey = row.type + '\u0000' + row.signature;
    if (!groups.has(row.type)) groups.set(row.type, []); groups.get(row.type).push(row);
    if (!synonyms.has(synonymKey)) synonyms.set(synonymKey, []); synonyms.get(synonymKey).push(row);
  }
  function build(row,random) {
    const word = row.word, lemma = vocabularyWord(word);
    const question = { id: word.id + ':' + locale, mode, word, locale, type: row.type,
      prompt: mode === 'vocabinput' ? glossText(word.wordInputPrompt)||row.text : lemma,
      answer: mode === 'vocabinput' ? inputAnswer(word) : row.text,
      example: { de: lemma, en: vocabularyMeaning(word, 'en'), ko: vocabularyMeaning(word, 'ko') } };
    if (mode === 'vocabinput') {
      question.acceptedAnswers = [...new Set(synonyms.get(row.type + '\u0000' + row.signature).flatMap(({ word: w }) => {
        return inputAnswers(w);
      }))];
      return hasLeakedVocabularyPrompt(question)?null:question;
    }
    const options = [{ id: word.id, text: row.text, type: row.type, meanings:{en:vocabularyMeaning(word,'en'),ko:vocabularyMeaning(word,'ko')} }];
    if(containsVocabularySpelling(row.text,row.spellingKeys))return null;
    const blocked = new Set(row.choiceKeys), questionSpellings=new Set(row.spellingKeys);
    for(const spelling of questionSpellings)for(const key of meanings.get(spelling)||[])blocked.add(key);
    for(const other of chooseMeaningDistractors(groups.get(row.type),{correct:row,blocked,random,eligible:other=>!containsVocabularySpelling(other.text,row.spellingKeys)})){
      options.push({id:other.word.id,text:other.text,type:other.type,meanings:{en:vocabularyMeaning(other.word,'en'),ko:vocabularyMeaning(other.word,'ko')}});
    }
    if (options.length < 2) return null;
    question.options = shuffle(options, random);
    return question;
  }
  return {
    all(random=Math.random){return rows.map(row=>build(row,random)).filter(Boolean);},
    choose(excludeId,random=Math.random){
      const start=Math.floor(random()*rows.length);let previous;
      for(let i=0;i<rows.length;i++){const row=rows[(start+i)%rows.length];if(row.word.id+':'+locale===excludeId){previous=row;continue;}const question=build(row,random);if(question)return question;}
      return previous?build(previous,random)||undefined:undefined;
    },
  };
}
function vocabularyQuestions(mode,words,locale='en',random=Math.random){return createVocabularyPool(mode,words,locale).all(random);}

function vocabularyAnswerCorrect(question,input) {
  return question.mode==='vocabmeaning'?input===question.word.id:question.collocationId?collocationAnswerCorrect(question,input):gradeInput(question,input);
}
return {createVocabularyPool,vocabularyQuestions,vocabularyAnswerCorrect};
}
export { snapshotQuestion as snapshotVocabularyQuestion } from './question-snapshot.js';
export function validVocabularyQuestion(question) {
  return !!(question && VOCABULARY_MODES.includes(question.mode) && question.word?.id && vocabularyWord(question.word)
    && /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(question.locale) && question.prompt && question.answer
    && (question.mode === 'vocabinput' ? Array.isArray(question.acceptedAnswers) && question.acceptedAnswers.length > 0 && question.acceptedAnswers.every(answer => typeof answer === 'string' && answer.trim())
      : Array.isArray(question.options) && question.options.length >= 2 && question.options.every(option => option.type === question.type && option.id && option.text)
        && question.options.some(option => option.id === question.word.id)));
}
