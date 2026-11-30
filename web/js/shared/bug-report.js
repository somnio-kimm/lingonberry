import {APP_NAME} from './app-config.js';
export const BUG_REPORT_FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSe_YV5mdjANouZlURD6yebs7bDUr4ZCM2K9QK44z8_dQi_IWA/viewform';
const REPORT_FIELD = 'entry.758401732'; // What happened? (paragraph)

export function prepareBugReport({app,diagnostics=''}) {
  if(![APP_NAME,'Learn Chinese','Learn German'].includes(app))throw new Error('Unknown report app');
  const url = new URL(BUG_REPORT_FORM);
  url.searchParams.set('hl','en');
  const info=String(diagnostics).trim();
  if(info){
    url.searchParams.set('usp','pp_url');
    url.searchParams.set(REPORT_FIELD,`What happened?\n\n\nApp and device diagnostics\n${info}`);
  }
  return {url:url.href};
}
