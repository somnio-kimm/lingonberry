import test from 'node:test';
import assert from 'node:assert/strict';
import {germanWords,chineseWords} from '../web/js/presentation/words.js';

test('legacy adapters preserve imported pronunciations for reading feedback',()=>{
 for(const [language,adapt,word,pronunciation] of [
  ['de',germanWords,'Auto','/ˈaʊ̯to/'],
  ['zh',chineseWords,'车','chē'],
 ]){
  const [entry]=adapt({targetLanguage:language,explanationLanguage:'en',
   entries:[{id:'a',word,partOfSpeech:'noun',meaning:'car',pronunciation}],
  });
  assert.equal(entry.pronunciation,pronunciation);
 }
});
