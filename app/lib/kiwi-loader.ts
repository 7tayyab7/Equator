export type KiwiAPI={setShopID:(shop:string)=>void;setLanguage:(language:string)=>void;loadSizing:(request:{productData:Record<string,unknown>;options:Record<string,unknown>;loaded?:(success:boolean)=>void})=>void};
declare global {interface Window {ks?:KiwiAPI}}

// A failed download must not leave every subsequent product sharing a pending
// promise. Keep concurrent callers together, but allow a fresh attempt on error.
export function createKiwiLoader(getWindow:()=>Window,getDocument:()=>Document,timeout=10000){
 let pending:Promise<KiwiAPI>|undefined;
 return function loadKiwi():Promise<KiwiAPI>{
  const win=getWindow();
  if(win.ks?.loadSizing)return Promise.resolve(win.ks);
  if(pending)return pending;
  const request=new Promise<KiwiAPI>((resolve,reject)=>{
   const script=getDocument().createElement('script');script.async=true;script.fetchPriority='low';
   script.src='https://app.kiwisizing.com/web/js/dist/kiwiSizing/plugin/SizingPlugin.prod.js';script.id='equator-kiwi-sdk';
   const fail=()=>{clearTimeout(timer);script.onload=null;script.onerror=null;script.remove();reject(new Error('Kiwi could not load'));};
   const timer=setTimeout(fail,timeout);
   script.onerror=fail;
   script.onload=()=>{if(win.ks?.loadSizing){clearTimeout(timer);resolve(win.ks);}else fail();};
   getDocument().head.append(script);
  });
  pending=request;
  void request.catch(()=>{if(pending===request)pending=undefined;});
  return request;
 };
}

// Prepare the size chart in the background once the product page has finished
// loading, so a customer's tap opens a chart that is already there instead of
// waiting for Kiwi's script, chart lookup and chart image one after another.
type IdleWindow=Pick<Window,'addEventListener'|'removeEventListener'|'setTimeout'|'clearTimeout'>&{document:{readyState:string};requestIdleCallback?:(callback:()=>void,options?:{timeout:number})=>number;cancelIdleCallback?:(handle:number)=>void};
export function whenPageIdle(win:IdleWindow,run:()=>void,timeout=2000){
 let idle:number|undefined,timer:number|undefined,done=false;
 const fire=()=>{if(done)return;done=true;run();};
 const schedule=()=>{
  if(win.requestIdleCallback)idle=win.requestIdleCallback(fire,{timeout});
  else timer=win.setTimeout(fire,600);
 };
 if(win.document.readyState==='complete')schedule();else win.addEventListener('load',schedule,{once:true});
 return()=>{done=true;win.removeEventListener('load',schedule);if(idle!==undefined)win.cancelIdleCallback?.(idle);if(timer!==undefined)win.clearTimeout(timer);};
}
