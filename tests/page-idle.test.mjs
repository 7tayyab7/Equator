import test from 'node:test';
import assert from 'node:assert/strict';
import {whenPageIdle} from '../app/lib/page-idle.ts';

function idleWindow(readyState,withIdle=true){
 const w={document:{readyState},listeners:{},idle:[],timers:[],
  addEventListener(type,fn){this.listeners[type]=fn;},removeEventListener(type){delete this.listeners[type];},
  setTimeout(fn){this.timers.push(fn);return this.timers.length;},clearTimeout(){this.timers=[];}};
 if(withIdle){w.requestIdleCallback=(fn,options)=>{w.idle.push({fn,options});return w.idle.length;};w.cancelIdleCallback=()=>{w.idle=[];};}
 return w;
}
test('size chart preparation waits for the page to finish loading, then for idle time',async()=>{
 const w=idleWindow('interactive');let runs=0;whenPageIdle(w,()=>runs++);
 assert.equal(w.idle.length,0);assert.equal(runs,0);
 w.listeners.load();assert.equal(w.idle.length,1);assert.equal(w.idle[0].options.timeout,2000);
 w.idle[0].fn();w.idle[0].fn();assert.equal(runs,1);
});
test('size chart preparation works without requestIdleCallback and can be cancelled',async()=>{
 const w=idleWindow('complete',false);let runs=0;whenPageIdle(w,()=>runs++);w.timers[0]();assert.equal(runs,1);
 const v=idleWindow('complete');let cancelledRuns=0;const cancel=whenPageIdle(v,()=>cancelledRuns++);cancel();
 assert.equal(v.idle.length,0);
 const u=idleWindow('loading');const stop=whenPageIdle(u,()=>cancelledRuns++);stop();assert.equal(u.listeners.load,undefined);assert.equal(cancelledRuns,0);
});
