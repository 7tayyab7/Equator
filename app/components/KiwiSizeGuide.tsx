import {ArrowIcon} from './ArrowIcon';
import {useEffect,useId,useRef,useState} from 'react';
import type {Product} from '../lib/product.server';
import {responsiveImage} from '../lib/images';
import {useCart} from './CartProvider';
import {createKiwiLoader,whenPageIdle} from '../lib/kiwi-loader';

const loadKiwi=createKiwiLoader(()=>window,()=>document);
// About 30 seconds of waiting in total, covering Kiwi's ~20 second warm-up.
const KIWI_OPEN_RETRIES=7,KIWI_OPEN_RETRY_MS=4000;

export function KiwiSizeGuide({product,variantID,sku,onVariantChange,onAdd,selectionPending=false}:{product:Product;variantID:string;sku:string;onVariantChange:(id:string)=>void;onAdd:()=>Promise<unknown>;selectionPending?:boolean}){
 const {ready,busy,error}=useCart();
 const selected=product.variants.nodes.find(value=>value.id===variantID);
 async function addFromGuide(){if(!selected?.availableForSale||busy)return;const added=await onAdd();if(added)setOpen(false);}
 const [open,setOpen]=useState(false),[enabled,setEnabled]=useState(false),[attempt,setAttempt]=useState(0),[status,setStatus]=useState<'loading'|'ready'|'unavailable'>('loading');
 const dialog=useRef<HTMLDialogElement>(null),mount=useRef<HTMLDivElement>(null),loaded=useRef('');
 const titleID=useId(),dialogID=useId();
 const opening=useRef(false);opening.current=open;
 const productID=product.id.split('/').pop()!;
 // Charts stored in Shopify arrive with the page, so they need no external
 // script. Kiwi remains only for products that have no Shopify chart yet.
 const shopifyCharts=product.sizeCharts||[],fromShopify=shopifyCharts.length>0;
 // A garment's measurements do not change when its purchase size changes.
 // Keep Kiwi's matching variant/SKU stable for this product mount.
 const chartSelection=useRef({variant:variantID.split('/').pop()||'',sku});
 const variant=chartSelection.current.variant,requestKey=productID;
 const productData=JSON.stringify({productID,title:product.title,images:product.gallery.nodes.map(image=>image.url),tags:product.tags.join(','),collections:product.collections.nodes.map(collection=>collection.id.split('/').pop()).join(','),vendor:product.vendor,type:product.productType,sku:chartSelection.current.sku});
 // Prepare the chart in the closed dialog once the page is idle, so it is
 // ready when a customer taps "Size guide". Hover, focus and touch still start
 // it sooner when a customer reaches for the button first.
 useEffect(()=>whenPageIdle(window,()=>setEnabled(true)),[]);
 useEffect(()=>{
  if(!open)return;
  mount.current?.querySelectorAll('img').forEach(image=>{image.fetchPriority='high';});
  const previous=document.activeElement as HTMLElement|null;
  dialog.current?.showModal();dialog.current?.querySelector('.kiwi-guide-body')?.scrollTo({top:0});
  return()=>{dialog.current?.close();if(previous?.isConnected)previous.focus();};
 },[open]);
 useEffect(()=>{
  const node=mount.current;if(fromShopify||!node||!enabled||loaded.current===requestKey&&node.querySelector('.ks-chart-tab-container'))return;
  let cancelled=false;loaded.current='';setStatus('loading');node.replaceChildren();
  const fail=()=>{if(!cancelled&&loaded.current!==requestKey)setStatus('unavailable');};
  // Kiwi marks snippet targets after discovery. Reset the owned target before
  // reinitializing it; an empty, previously marked target is otherwise skipped.
  node.className='';
  const detect=()=>{
   const chart=node.querySelector('.ks-chart-tab-container');
   const images=chart?Array.from(chart.querySelectorAll('img')):[];
   images.forEach((image,index)=>{
    if(!image.alt)image.alt=`${product.title} size chart ${index+1}, supplied by Equator`;
    // Native closed dialogs are display:none. Promote Kiwi's lazy sources so the
    // real chart can download before opening, instead of waiting for visibility.
    image.loading='eager';image.decoding='async';image.fetchPriority=opening.current?'high':'low';
    const source=image.getAttribute('data-src'),sourceSet=image.getAttribute('data-srcset');
    if(sourceSet&&image.getAttribute('srcset')!==sourceSet)image.srcset=sourceSet;
    if(source&&image.getAttribute('src')!==source)image.src=source;
   });
   const rendered=chart&&(chart.querySelector('table')||images.length&&images.every(image=>image.complete&&image.naturalWidth>0)||!images.length&&chart.textContent?.trim());
   if(!cancelled&&rendered){loaded.current=requestKey;setStatus('ready');}
  };
  const observer=new MutationObserver(detect);observer.observe(node,{subtree:true,childList:true,attributes:true,attributeFilter:['src','class']});
  node.addEventListener('load',detect,true);
  let retry:ReturnType<typeof setTimeout>|undefined;
  const timer=setTimeout(fail,22000);
  const start=(canRetry:boolean)=>void loadKiwi().then(api=>{
   if(cancelled)return;
   api.setShopID('equatorstores.myshopify.com');api.setLanguage('en');
   // The requested container is Kiwi's embedded-snippet target. Its data
   // attributes select inline rendering inside our accessible modal. Passing
   // a second injectionSelector would create an additional chart instance.
   api.loadSizing({productData:JSON.parse(productData),options:{},loaded:success=>{if(!success)fail();}});
   detect();
  }).catch(()=>{if(cancelled)return;if(canRetry)retry=setTimeout(()=>start(false),300);else fail();});
  start(true);
  return()=>{cancelled=true;observer.disconnect();node.removeEventListener('load',detect,true);clearTimeout(timer);if(retry)clearTimeout(retry);};
 },[fromShopify,enabled,requestKey,productData,product.title,attempt]);
 // Kiwi answers "no chart" for about 20 seconds while it prepares a product it
 // has not served recently. Ask again only while the customer has the guide
 // open, a few seconds apart and a limited number of times.
 const [openRetries,setOpenRetries]=useState(0);
 useEffect(()=>{
  if(fromShopify||!open||status!=='unavailable'||openRetries>=KIWI_OPEN_RETRIES)return;
  const timer=setTimeout(()=>{setOpenRetries(value=>value+1);setAttempt(value=>value+1);},KIWI_OPEN_RETRY_MS);
  return()=>clearTimeout(timer);
 },[open,status,openRetries]);
 const waiting=!fromShopify&&(status==='loading'||status==='unavailable'&&open&&openRetries<KIWI_OPEN_RETRIES);
 return <>
  {!fromShopify&&<link rel="preconnect" href="https://app.kiwisizing.com"/>}
  {!fromShopify&&<link rel="preconnect" href="https://cdn.kiwisizing.com"/>}
  <button type="button" className="pdp-size-guide kiwi-guide-trigger" aria-haspopup="dialog" aria-controls={dialogID} aria-expanded={open} onPointerEnter={()=>setEnabled(true)} onFocus={()=>setEnabled(true)} onTouchStart={()=>setEnabled(true)} onClick={()=>{setEnabled(true);if(status==='unavailable')setAttempt(value=>value+1);setOpen(true);}}>Size guide</button>
  <dialog id={dialogID} className="kiwi-guide-dialog" ref={dialog} aria-labelledby={titleID} onCancel={()=>setOpen(false)} onClose={()=>setOpen(false)} onClick={event=>{if(event.target===event.currentTarget){const box=event.currentTarget.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)setOpen(false);}}}>
   <header><h2 id={titleID}>Size guide</h2><button type="button" aria-label="Close size guide" onClick={()=>setOpen(false)}>×</button></header>
   <div className="kiwi-guide-body">
    <p className="kiwi-guide-product">{product.title}</p>
    {waiting&&<p className="kiwi-guide-status" role="status">Loading size chart…</p>}
    {fromShopify
     // Downloaded in the background once the page is idle (or when the customer
     // reaches for the button), so the chart is already there when it opens.
     ?<div className="size-chart-images">{shopifyCharts.flatMap(chart=>chart.images.map(image=>({chart,image}))).map(({chart,image},index)=><img key={`${chart.id}-${image.url}`} {...responsiveImage(image.url,900,[450,700,900,1200,1600],'(max-width:767px) calc(100vw - 48px), 492px',image.width)} width={image.width} height={image.height} alt={image.altText||`${product.title} size chart${index?` ${index+1}`:''}`} loading={enabled?'eager':'lazy'} decoding="async"/>)}</div>
     :<div key={requestKey} id="KiwiSizingChart" ref={mount} data-product={productID} data-variant={variant} data-display-mode="0" data-recommender-display-mode="0"/>}
    <div className="kiwi-guide-photos">{product.gallery.nodes.slice(0,2).map((image,index)=><img key={image.url} {...responsiveImage(image.url,400,[200,400,600,800],'(max-width:767px) 40vw, 240px',image.width)} width={image.width} height={image.height} alt={`${product.title} — view ${index+1}`} loading="lazy" decoding="async"/>)}</div>
    {!fromShopify&&status==='unavailable'&&!waiting&&<div className="kiwi-guide-status" role="status"><p>The size chart could not be loaded here.</p><button type="button" onClick={()=>{setOpenRetries(0);setAttempt(value=>value+1);}}>Try again</button><a href="https://wa.me/923334919028" target="_blank" rel="noopener noreferrer">Ask Equator for sizing help <ArrowIcon direction="up-right"/></a></div>}
   </div>
   <footer className="kiwi-guide-footer">
    <fieldset className="quick-add-sizes" disabled={!ready||busy||selectionPending}><legend>Select size</legend>{product.variants.nodes.map(value=><label key={value.id} data-unavailable={!value.availableForSale}><input type="radio" name={`${dialogID}-size`} checked={variantID===value.id} disabled={!value.availableForSale} onChange={()=>onVariantChange(value.id)}/><span>{value.selectedOptions.map(option=>option.value).join(' / ')}{!value.availableForSale?' · Sold out':''}</span></label>)}</fieldset>
    {error&&<p role="alert">{error}</p>}
    <div className="kiwi-guide-purchase"><strong>{selected&&new Intl.NumberFormat('en-PK',{style:'currency',currency:selected.price.currencyCode,maximumFractionDigits:0}).format(Number(selected.price.amount))}</strong><button className="pdp-add" onClick={()=>void addFromGuide()} disabled={!ready||busy||selectionPending||!selected?.availableForSale}>{busy?'Adding…':selectionPending?'Updating…':selected?.availableForSale?'Add to bag':'Sold out'}</button></div>
   </footer>
  </dialog>
 </>;
}
