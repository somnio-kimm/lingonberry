import {renderQuizMeaning,renderQuizMeaningChoices} from './meaning-display.js';
import {bindQuizWordDetails} from './study-components.js';
import {escapeHtml as e} from './ui.js';
import {bindTypingAnswer} from './typing-answer.js';
import {renderVocabularyHints} from './vocabulary-learning-view.js';
import {withVocabularyLearning} from './vocabulary-learning.js';

/** One default vocabulary screen. Adapters own language rules, filters and persistence. */
export function renderVocabularyView(host,config,session={}){
 const {mode,language,labels}=config,meaning=mode==='vocabmeaning';
 let alive=true,generation=0,question,input='',selected='',feedback='';
 let status='all',pos='all',open=false,typing,prepared,preparedWords=[],preparedLocale,disposeDetails;
 const filters=()=>({status,pos,open});
 const learning=q=>({language,locale:config.locale(),...config.learning?.(q)});
 function stopAudio(){generation++;config.stopAudio();}
 function next(){
  if(!alive)return;
  disposeDetails?.();
  if(session.question)question=session.question;
  else{
   const words=config.words(filters()),locale=config.questionLocale?.()||config.locale();
   if(!prepared||locale!==preparedLocale||words.length!==preparedWords.length||words.some((word,index)=>word!==preparedWords[index])){
    prepared=config.createPool(words,locale);preparedWords=words.slice();preparedLocale=locale;
   }
   question=prepared.choose(question?.id||session.previousId);
  }
  config.onQuestion?.(question);input='';selected='';feedback='';draw();
 }
 function submit(value=input){
  if(!alive||!question||feedback||typing?.isComposing||!value.trim())return;
  const option=meaning?question.options.find(row=>row.id===value):undefined;
  if(meaning&&!option)return;
  const correct=config.answerCorrect(question,value),displayInput=meaning?option.text:value;
  input=displayInput;selected=meaning?value:'';feedback=correct?'correct':'wrong';
  host.querySelector('#vocab-answer')?.blur();
  config.record(withVocabularyLearning(question,learning(question)),value,correct,{displayInput},session);
  session.onAnswer?.(correct,displayInput);config.feedback(correct);draw();config.update?.();
 }
 function speak(text){
  if(!alive)return;
  const ticket=generation,message=host.querySelector('.vocab-speech-status');if(message)message.hidden=true;
  const fail=()=>{if(alive&&ticket===generation&&message?.isConnected){message.textContent=labels.audioError;message.hidden=false;}};
  try{Promise.resolve(config.speak(text,fail)).catch(fail);}catch{fail();}
 }
 function draw(){
  if(!alive)return;
  typing?.destroy();typing=undefined;stopAudio();
  const checked=!!feedback;
  const canSpeak=question&&config.canSpeakWord?.(question)!==false;
  const audio=`<button type="button" class="word-listen" id="vocab-listen" data-quiz-speak aria-label="${e(labels.listen)}" ${canSpeak?'':'disabled'}>🔊</button>`;
  const wordTrigger=markup=>checked&&config.openDetails?`<button type="button" class="vocab-word-trigger" data-open-vocab-word aria-haspopup="dialog">${markup}</button>`:markup;
  const prompt=question&&(!meaning&&!question.collocationId?renderQuizMeaning(question.prompt,question.word):config.renderPrompt?.(question)||e(question.prompt));
  const choiceLabels=meaning&&question?renderQuizMeaningChoices(question.options):[];
  const correction=checked&&question?`<span class="vocab-correction" lang="${e(language)}">${config.renderAnswer?.(question)||e(question.answer)}</span>`:'';
  host.innerHTML=`<div class="lexicon-view vocabulary-view"><div class="sentence-quiz-header vocab-quiz-header"><div class="section-title">${e(labels.title)}</div></div>${session.question?'':config.filters?.(filters())||''}${question?`
   <div class="vocab-test quiz-after-filter" data-question-id="${e(question.id)}" data-vocab-mode="${mode}"><section class="panel card vocab-question lexicon-question ${feedback}" data-question-word="${e(question.word.id)}">
    ${!meaning&&checked?`<div class="vocab-question-top vocab-question-top--audio">${audio}</div>`:''}<div class="vocab-prompt" lang="${e(meaning?language:question.locale)}">${meaning?wordTrigger(prompt):prompt}</div>
    ${meaning?'':`<div class="vocab-answer-cell ${feedback||'active'}">${checked?`<div role="status" aria-label="${e(correctLabel())}">${wordTrigger(correction)}${feedback==='wrong'?`<span class="vocab-wrong" lang="${e(language)}">${e(input)}</span>`:''}</div>`:`<input id="vocab-answer" type="text" inputmode="text" enterkeyhint="done" lang="${e(config.inputLanguage||language)}" aria-label="${e(labels.answer)}" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" maxlength="120" value="${e(input)}">`}</div>`}
    ${!meaning&&!checked?renderVocabularyHints(question,{language,locale:config.locale()}):''}<p class="vocab-speech-status lexicon-audio-status" role="status" hidden></p></section>
    ${meaning?`<div class="vocab-options lexicon-options">${question.options.map((option,index)=>`<button class="vocab-choice ${checked?option.id===question.word.id?'correct':option.id===selected?'wrong':'':''}" data-vocab-option="${e(option.id)}" data-option="${e(option.id)}" data-vocab-type="${e(option.type)}" lang="${e(question.locale)}" ${checked?'disabled':''}>${choiceLabels[index]}</button>`).join('')}</div>`:''}
    ${checked?`<div class="quiz-next-bar" data-vocab-next-slot><button class="primary btn-primary" id="vocab-next" data-next>${e(labels.next)}</button></div>`:`<div class="quiz-action-bar">${meaning?'':`<button class="primary submit-pill" id="vocab-submit" data-submit disabled>${e(labels.submit)}</button>`}<button class="btn-small vocab-skip" id="vocab-skip" data-skip>${e(labels.skip)}</button></div>`}</div>`:`<section class="panel card quiz-after-filter"><p>${e(labels.empty)}</p></section>`}${config.warning?.()?`<p role="status">${e(config.warning())}</p>`:''}</div>`;
  if(config.bindFilters&&!session.question)config.bindFilters(host,next);
  else if(!session.question){
   const fold=host.querySelector('.filter-fold');if(fold){fold.open=open;fold.ontoggle=()=>open=fold.open;}
   host.querySelectorAll('[data-f]').forEach(button=>button.onclick=()=>{status=button.dataset.f;next();});
   host.querySelectorAll('[data-tag]').forEach(button=>button.onclick=()=>{pos=button.dataset.tag;next();});
  }
  if(!question)return;
  if(canSpeak)host.querySelector('#vocab-listen')?.addEventListener('click',()=>speak(config.spokenWord(question)));
  const field=host.querySelector('#vocab-answer');if(field)typing=bindTypingAnswer(field,{button:host.querySelector('#vocab-submit'),onChange:value=>input=value,onSubmit:submit,isActive:()=>alive&&!feedback});
  host.querySelectorAll('[data-vocab-option]').forEach(button=>button.onclick=()=>submit(button.dataset.vocabOption));
  const nextButton=host.querySelector('#vocab-next');
  nextButton?.addEventListener('click',()=>{
   if(!alive)return;
   disposeDetails?.();
   session.onNext?session.onNext():next();
  });
  const wordButton=host.querySelector('[data-open-vocab-word]');
  if(wordButton)disposeDetails=bindQuizWordDetails(wordButton,nextButton,options=>config.openDetails(question,options));
  host.querySelector('#vocab-skip')?.addEventListener('click',()=>{if(alive)session.onSkip?session.onSkip():next();});
 }
 function correctLabel(){return feedback==='correct'?labels.correct:labels.incorrect;}
 next();
 return()=>{if(!alive)return;alive=false;disposeDetails?.();typing?.destroy();stopAudio();host.querySelector('#vocab-answer')?.blur();host.querySelectorAll('button,.filter-fold').forEach(node=>{node.onclick=null;node.ontoggle=null;});};
}
