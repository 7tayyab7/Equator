// Run work once the page has finished loading and the browser is idle, so it
// never competes with the page itself (used to prepare size charts early).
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
