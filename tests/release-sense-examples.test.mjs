import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,explanationFixture} from './package-fixture.js';
import {assembleStudy} from '../web/js/packages/study.js';
import {studyWords,studyProfiles} from '../web/js/presentation/study-profiles.js';
import {createLexiconQuestions} from '../web/js/shared/lexicon-questions.js';
import {createReviewContentPolicy} from '../web/js/shared/review-content.js';
import {readDictionaryMeanings,selectSenseExamples} from '../web/js/shared/word-example.js';
import {hasClozeTranslationTarget} from '../web/js/shared/cloze-translation.js';
import {hasLeakedVocabularyPrompt} from '../web/js/shared/vocabulary.js';

test('numbered Japanese meanings display their own translated primary and supplemental examples',()=>{
 const {data:core}=fixture({id:'ja-core',targetLanguage:'ja',entries:[{
  id:'ja-tingle',word:'しびれる',partOfSpeech:'verb',pronunciation:'しびれる',
  example:{text:'足がしびれる。'},additionalExamples:[{text:'彼の演奏にはしびれる。'}],
 }]});
 const {data:pair}=explanationFixture(core,'en',{entries:[{
  id:'ja-tingle',meaning:'be electrified; go numb',meanings:['be electrified','go numb'],
  exampleTranslation:'My legs go numb.',additionalExampleTranslations:['His performance gives me chills.'],
  exampleMeaningIndexes:[2,1],
 }]});
 const [word]=studyWords(assembleStudy(core,pair));
 assert.deepEqual(readDictionaryMeanings(word,'ja'),['be electrified','go numb']);
 assert.deepEqual(selectSenseExamples(word,'ja').map(({number,example})=>[number,example.text,example.studyTranslation]),[
  [2,'足がしびれる。','My legs go numb.'],[1,'彼の演奏にはしびれる。','His performance gives me chills.'],
 ]);
});

test('an exact package translation span survives projection into a Cloze example',()=>{
 const {data:core}=fixture({id:'en-core',targetLanguage:'en',entries:[{
  id:'en-dash',word:'dash',partOfSpeech:'verb',example:{text:'They dash for the bus.'},
 }]});
 const {data:pair}=explanationFixture(core,'ko',{entries:[{
  id:'en-dash',meaning:'돌진하다',exampleTranslation:'그들은 버스를 타려고 뛰어간다.',
  exampleTranslationFocus:{start:12,text:'뛰어간다'},
 }]});
 const [word]=studyWords(assembleStudy(core,pair));
 const engine=createLexiconQuestions(studyProfiles.en);
 const pool=engine.createSentencePool('cloze',[word],'ko');
 const question=pool.buildCandidate(pool.candidates[0].id,Math.random,{typing:true});
 assert.equal(hasClozeTranslationTarget(question,word.examples[0].studyTranslation,'en','ko'),true);
});

test('reference-only entries keep a dictionary example and stay out of scored pools and retests',()=>{
 const entry=(word,referenceOnly)=>({id:word,word,partOfSpeech:'noun',referenceOnly,example:{text:'I saw a '+word+'.'}});
 const {data:core}=fixture({id:'en-core',targetLanguage:'en',entries:[
  entry('cat',false),entry('dog',false),entry('relic',true),
 ]});
 const {data:pair}=explanationFixture(core,'en',{entries:core.entries.map(row=>({
  id:row.id,meaning:({cat:'a domestic feline',dog:'a domestic canine',relic:'an object from the past'})[row.word],exampleTranslation:row.example.text,
 }))});
 const study=assembleStudy(core,pair),words=studyWords(study),engine=createLexiconQuestions(studyProfiles.en);
 assert.equal(selectSenseExamples(words[2],'en')[0].example.text,'I saw a relic.');
 assert.equal(engine.vocabularyQuestions('vocabmeaning',words).length,2);
 assert.ok(engine.vocabularyQuestions('vocabmeaning',words).every(q=>q.options.every(option=>option.id!=='relic')));
 for(const mode of ['vocabinput','vocabmeaning','listenword','listensentence','cloze','scramble']){
  const questions=mode.startsWith('vocab')?engine.vocabularyQuestions(mode,words):mode.startsWith('listen')?engine.listeningQuestions(mode,words):engine.sentenceQuestions(mode,words);
  assert.equal(questions.length,2);
  assert.ok(questions.every(q=>q.word.id!=='relic'&&!q.options?.some(option=>option.id==='relic')));
 }
 const review=createReviewContentPolicy(study);
 assert.equal(review.isCurrent({word:words[2]}),false);
 assert.equal(review.isCurrent({word:words[0],options:[{id:'relic'}]}),false);
 assert.equal(review.isCurrent({word:words[0]}),true);
});

import {groupHeadwords} from '../web/js/shared/headwords.js';
import {readDictionaryMeaningRows} from '../web/js/shared/word-example.js';
import {renderDictionaryMeanings} from '../web/js/shared/study-components.js';
import {canPlayBareChineseWord,listeningQuestions} from '../web/languages/zh/js/services/listening-tests.js';
import {chineseHeadwordMarkup} from '../web/languages/zh/js/services/pinyin.js';
import {clozeQuestions,scrambleQuestions} from '../web/languages/de/js/core/sentence-quizzes.js';

test('Chinese same-level homographs display the reading with its own meaning and do not speak it bare',()=>{
 const row=(id,hanzi,pronunciation,base,tone,studyMeaning)=>({
  id,hanzi,pronunciation,hskLevel:4,studyMeaning,partOfSpeech:'Noun',
  syllables:[{hanzi,base,tone}],sentences:[{hanzi:'请比较'+hanzi+'字。'}],
 });
 const empty=row('empty','空','kōng','kong',1,'empty');
 const leisure=row('leisure','空','kòng','kong',4,'spare time');
 const book=row('book','书','shū','shu',1,'book');
 const words=[empty,leisure,book],[grouped]=groupHeadwords(words);
 assert.equal(grouped.senses.length,2);
 assert.deepEqual(readDictionaryMeaningRows(grouped,'zh'),[
  {meaning:'empty',readings:['kōng']},{meaning:'spare time',readings:['kòng']},
 ]);
 assert.doesNotMatch(chineseHeadwordMarkup(grouped),/kōng/);
 const markup=renderDictionaryMeanings(grouped,'zh');
 assert.match(markup,/kōng<\/span> empty/);
 assert.match(markup,/kòng<\/span> spare time/);
 assert.equal(canPlayBareChineseWord(leisure,words),false);
 assert.deepEqual(listeningQuestions('listenword',[leisure,book],'en',words).map(q=>q.word.id),['book']);
 assert.deepEqual(listeningQuestions('listensentence',[leisure,book],'en',words).map(q=>q.word.id),['leisure','book']);
});

test('German reference-only example never enters either scored sentence pool',()=>{
 const word={id:'wort',lemma:'Wort',pos:'noun',examples:[
  {de:'Ein neues Wort.'},{de:'Das alte Wort kenne ich.',practiceEligible:false},
 ]};
 assert.deepEqual(clozeQuestions([word]).map(q=>q.example.de),['Ein neues Wort.']);
 assert.deepEqual(scrambleQuestions([word]).map(q=>q.example.de),['Ein neues Wort.']);
 assert.equal(word.examples.length,2);
});

test('recall uses a reviewed cue without merging lines or exposing an accepted spelling',()=>{
 const engine=createLexiconQuestions(studyProfiles.en);
 const word={id:'catalogue',lemma:'catalogue',pos:'noun',aliases:['catalog'],studyMeaning:'an ordered list\nBritish spelling of catalog'};
 assert.deepEqual(engine.vocabularyQuestions('vocabinput',[word]),[]);
 const [question]=engine.vocabularyQuestions('vocabinput',[{...word,wordInputPrompt:'an ordered list\na collection of product information'}]);
 assert.equal(question.prompt,'an ordered list\na collection of product information');
 assert.equal(engine.vocabularyAnswerCorrect(question,'catalog'),true);
});

test('recall guards embedded CJK target spellings in usage notes',()=>{
 const engine=createLexiconQuestions(studyProfiles.ja);
 const word={id:'forest',lemma:'森',pos:'noun',studyMeaning:'a forest, as in 森林'};
 assert.deepEqual(engine.vocabularyQuestions('vocabinput',[word]),[]);
 assert.equal(engine.vocabularyQuestions('vocabinput',[{...word,wordInputPrompt:'a forest'}]).length,1);
});

test('word-audio eligibility leaves the sentence in listening practice',()=>{
 const engine=createLexiconQuestions(studyProfiles.en);
 const word={id:'audio',lemma:'read',wordListeningEligible:false,pos:'verb',studyMeaning:'study written text',
  examples:[{de:'I read each line carefully.',text:'I read each line carefully.'}]};
 assert.deepEqual(engine.listeningQuestions('listenword',[word]),[]);
 assert.equal(engine.listeningQuestions('listensentence',[word]).length,1);
});

test('Meaning Quiz uses reviewed wording and withholds choices containing the tested spelling',()=>{
 const engine=createLexiconQuestions(studyProfiles.ja);
 for(const [locale,cue,raw] of [
  ['en','one’s own','one’s own, as in 自らの'],
  ['ko','자신의','자신의, 自らの로 쓰일 때'],
 ]){
  const word={id:'self',lemma:'自ら',pos:'pronoun',studyMeaning:raw,wordInputPrompt:cue};
  const distractingNote={id:'person',lemma:'本人',pos:'pronoun',studyMeaning:'the person, compare 自ら'};
  const foil={id:'others',lemma:'他人',pos:'pronoun',studyMeaning:locale==='en'?'other people':'다른 사람'};
  const q=engine.createVocabularyPool('vocabmeaning',[word,distractingNote,foil],locale).choose(undefined,()=>0);
  assert.equal(q.word.id,word.id);
  assert.equal(q.options.find(option=>option.id===word.id).text,cue);
  assert.ok(q.options.every(option=>!option.text.includes('自ら')));
  const historical={...q,options:q.options.map(option=>option.id===word.id?{...option,text:raw}:option)};
  assert.equal(hasLeakedVocabularyPrompt(historical),true);
  assert.equal(word.studyMeaning,raw);
 }
});

test('the Word Input leak guard folds apostrophes exactly as the typed grader does',()=>{
 const engine=createLexiconQuestions(studyProfiles.en);
 const word={id:'palm',lemma:"cross someone's palm",pos:'verb',studyMeaning:'Give money, as in cross someone’s palm with silver.'};
 assert.equal(engine.vocabularyQuestions('vocabinput',[word]).length,0);
 const [q]=engine.vocabularyQuestions('vocabinput',[{...word,wordInputPrompt:'Give someone money as a payment or inducement.'}]);
 assert.ok(engine.vocabularyAnswerCorrect(q,'cross someone’s palm'));
});
