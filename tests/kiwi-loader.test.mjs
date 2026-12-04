import test from 'node:test';
import assert from 'node:assert/strict';
import {createKiwiLoader} from '../app/lib/kiwi-loader.ts';

function fixture(timeout=1000){
 const scripts=[],win={};
 const doc={createElement:()=>({remove(){this.removed=true;}}),head:{append:script=>scripts.push(script)}};
 return {scripts,win,load:createKiwiLoader(()=>win,()=>doc,timeout)};
}
test('concurrent product requests share one SDK download',async()=>{
 const f=fixture(),a=f.load(),b=f.load();assert.equal(a,b);assert.equal(f.scripts.length,1);
 f.win.ks={loadSizing(){}};f.scripts[0].onload();assert.equal(await a,f.win.ks);
 assert.equal(await f.load(),f.win.ks);assert.equal(f.scripts.length,1);
});
test('failed SDK downloads can be retried on the next product or click',async()=>{
 const f=fixture(),a=f.load();f.scripts[0].onerror();await assert.rejects(a);
 assert.equal(f.scripts[0].removed,true);
 const b=f.load();assert.equal(f.scripts.length,2);f.win.ks={loadSizing(){}};f.scripts[1].onload();assert.equal(await b,f.win.ks);
});
test('stalled downloads expire rather than poisoning the shared loader',async()=>{
 const f=fixture(5);await assert.rejects(f.load());assert.equal(f.scripts[0].removed,true);
 const b=f.load();f.win.ks={loadSizing(){}};f.scripts[1].onload();assert.equal(await b,f.win.ks);
});
test('a script load without the Kiwi API also permits recovery',async()=>{
 const f=fixture(),a=f.load();f.scripts[0].onload();await assert.rejects(a);
 const b=f.load();f.win.ks={loadSizing(){}};f.scripts[1].onload();await b;
});
function idleWindow(readyState,withIdle=true){
 const w={document:{readyState},listeners:{},idle:[],timers:[],
  addEventListener(type,fn){this.listeners[type]=fn;},removeEventListener(type){delete this.listeners[type];},
  setTimeout(fn){this.timers.push(fn);return this.timers.length;},clearTimeout(){this.timers=[];}};
 if(withIdle){w.requestIdleCallback=(fn,options)=>{w.idle.push({fn,options});return w.idle.length;};w.cancelIdleCallback=()=>{w.idle=[];};}
 return w;
}
test('size chart preparation waits for the page to finish loading, then for idle time',async()=>{
 const {whenPageIdle}=await import('../app/lib/kiwi-loader.ts');
 const w=idleWindow('interactive');let runs=0;whenPageIdle(w,()=>runs++);
 assert.equal(w.idle.length,0);assert.equal(runs,0);
 w.listeners.load();assert.equal(w.idle.length,1);assert.equal(w.idle[0].options.timeout,2000);
 w.idle[0].fn();w.idle[0].fn();assert.equal(runs,1);
});
test('size chart preparation works without requestIdleCallback and can be cancelled',async()=>{
 const {whenPageIdle}=await import('../app/lib/kiwi-loader.ts');
 const w=idleWindow('complete',false);let runs=0;whenPageIdle(w,()=>runs++);w.timers[0]();assert.equal(runs,1);
 const v=idleWindow('complete');let cancelledRuns=0;const cancel=whenPageIdle(v,()=>cancelledRuns++);cancel();
 assert.equal(v.idle.length,0);
 const u=idleWindow('loading');const stop=whenPageIdle(u,()=>cancelledRuns++);stop();assert.equal(u.listeners.load,undefined);assert.equal(cancelledRuns,0);
});
