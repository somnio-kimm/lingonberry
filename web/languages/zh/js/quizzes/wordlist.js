import {canPlayBareChineseWord} from '../services/listening-tests.js';
import {headwordsForInventory} from '../../../../js/shared/headwords.js';
import {renderLexiconWordList} from '../../../../js/shared/lexicon-wordlist-view.js';
import {collocationPreview} from '../../../../js/shared/collocation-view.js';
import {escapeHtml as e} from '../../../../js/shared/ui.js';
import {Store} from '../services/store.js';
import {chineseHeadwordMarkup} from '../services/pinyin.js';
import {TTS} from '../services/tts.js';
import {Haptic} from '../services/haptic.js';
import {matchesWordSearch,wordSearchQuery} from '../services/word-search.js';
import {showStatusSheet,wordlistCombinedFilterMarkup,hskBandLabel,filterByStudyStatus,filterByPosTag,chineseHeadwordTypes,chineseHeadwordStatus} from '../components.js';
import {t,wordMeaning} from '../services/i18n.js';
export function renderWordList(el){
 const active=Store.activeWords,headwords=headwordsForInventory(Store.words);let visible=new Map(),status='all',tag='all',search='',open=false;
 const text=key=>t({'Word List':'wordlistTitle','Search':'searchPlaceholder','Speak Word':'listenWord','New':'statusNew','Learning':'statusLearning','Mastered':'statusMastered','Show More Words':'showMoreWords','No Matching Words':'noSearchResults'}[key]||key);
 return renderLexiconWordList(el,{t:text,query:search,language:'zh',locale:Store.uiLang,showCount:true,headingClass:'wl-py-hz',filters:initial=>wordlistCombinedFilterMarkup(filterByPosTag(active,tag),status,filterByStudyStatus(active,status),tag,active,open,initial,true),getWords:()=>{const query=wordSearchQuery(search);const rows=headwords.group(filterByPosTag(filterByStudyStatus(active,status),tag)).filter(word=>(word.senses||[word]).some(sense=>matchesWordSearch(sense,query)));visible=new Map(rows.map(word=>[word.id,word]));return rows;},readStatus:chineseHeadwordStatus,renderHeading:chineseHeadwordMarkup,canSpeakWord:word=>canPlayBareChineseWord(word,Store.words),readMeaning:wordMeaning,renderTags:word=>`<span class="wl-tag wl-hsk">${e(hskBandLabel(word.hskLevel))}</span>${chineseHeadwordTypes(word).map(label=>`<span class="wl-tag wl-pos">${e(label)}</span>`).join('')}`,renderPreview:collocationPreview},{
  bindFilters:(host,refresh)=>{const fold=host.querySelector('.filter-fold');fold.ontoggle=()=>{if(fold.isConnected)open=fold.open;};host.querySelectorAll('[data-f]').forEach(button=>button.onclick=()=>{status=button.dataset.f;Haptic.light();refresh(true);});host.querySelectorAll('[data-tag]').forEach(button=>button.onclick=()=>{tag=decodeURIComponent(button.dataset.tag);Haptic.light();refresh(true);});},
  setQuery:value=>search=value,openWord:(id,refresh)=>showStatusSheet(id,refresh,visible.get(id)),speakWord:id=>TTS.speak(visible.get(id).hanzi),
 });
}
