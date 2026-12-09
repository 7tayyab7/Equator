import {useEffect,useId,useRef,useState} from 'react';
import type {Product} from '../lib/product.server';
import type {SizeChart} from '../lib/size-charts';
import {responsiveImage} from '../lib/images';
import {useCart} from './CartProvider';
import {whenPageIdle} from '../lib/page-idle';

// The product's size charts come from Shopify with the page (see
// lib/size-charts.ts). Render this only for products that have at least one.
export function SizeGuide({product,charts,variantID,onVariantChange,onAdd,selectionPending=false}:{product:Product;charts:SizeChart[];variantID:string;onVariantChange:(id:string)=>void;onAdd:()=>Promise<unknown>;selectionPending?:boolean}){
 const {ready,busy,error}=useCart();
 const selected=product.variants.nodes.find(value=>value.id===variantID);
 async function addFromGuide(){if(!selected?.availableForSale||busy)return;const added=await onAdd();if(added)setOpen(false);}
 const [open,setOpen]=useState(false),[prepared,setPrepared]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 const titleID=useId(),dialogID=useId();
 // Download the chart images in the background once the page is idle, so they
 // are already there when a customer taps "Size guide". Reaching for the
 // button (hover, focus, touch) starts it sooner.
 useEffect(()=>whenPageIdle(window,()=>setPrepared(true)),[]);
 useEffect(()=>{
  if(!open)return;
  const previous=document.activeElement as HTMLElement|null;
  dialog.current?.showModal();dialog.current?.querySelector('.kiwi-guide-body')?.scrollTo({top:0});
  return()=>{dialog.current?.close();if(previous?.isConnected)previous.focus();};
 },[open]);
 const images=charts.flatMap(chart=>chart.images.map(image=>({chart,image})));
 return <>
  <button type="button" className="pdp-size-guide kiwi-guide-trigger" aria-haspopup="dialog" aria-controls={dialogID} aria-expanded={open} onPointerEnter={()=>setPrepared(true)} onFocus={()=>setPrepared(true)} onTouchStart={()=>setPrepared(true)} onClick={()=>{setPrepared(true);setOpen(true);}}>Size guide</button>
  <dialog id={dialogID} className="kiwi-guide-dialog" ref={dialog} aria-labelledby={titleID} onCancel={()=>setOpen(false)} onClose={()=>setOpen(false)} onClick={event=>{if(event.target===event.currentTarget){const box=event.currentTarget.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)setOpen(false);}}}>
   <header><h2 id={titleID}>Size guide</h2><button type="button" aria-label="Close size guide" onClick={()=>setOpen(false)}>×</button></header>
   <div className="kiwi-guide-body">
    <p className="kiwi-guide-product">{product.title}</p>
    <div className="size-chart-images">{images.map(({chart,image},index)=><img key={`${chart.id}-${image.url}`} {...responsiveImage(image.url,900,[450,700,900,1200,1600],'(max-width:767px) calc(100vw - 48px), 492px',image.width)} width={image.width} height={image.height} alt={image.altText||`${product.title} size chart${index?` ${index+1}`:''}`} loading={prepared?'eager':'lazy'} decoding="async"/>)}</div>
    <div className="kiwi-guide-photos">{product.gallery.nodes.slice(0,2).map((image,index)=><img key={image.url} {...responsiveImage(image.url,400,[200,400,600,800],'(max-width:767px) 40vw, 240px',image.width)} width={image.width} height={image.height} alt={`${product.title} — view ${index+1}`} loading="lazy" decoding="async"/>)}</div>
   </div>
   <footer className="kiwi-guide-footer">
    <fieldset className="quick-add-sizes" disabled={!ready||busy||selectionPending}><legend>Select size</legend>{product.variants.nodes.map(value=><label key={value.id} data-unavailable={!value.availableForSale}><input type="radio" name={`${dialogID}-size`} checked={variantID===value.id} disabled={!value.availableForSale} onChange={()=>onVariantChange(value.id)}/><span>{value.selectedOptions.map(option=>option.value).join(' / ')}{!value.availableForSale?' · Sold out':''}</span></label>)}</fieldset>
    {error&&<p role="alert">{error}</p>}
    <div className="kiwi-guide-purchase"><strong>{selected&&new Intl.NumberFormat('en-PK',{style:'currency',currency:selected.price.currencyCode,maximumFractionDigits:0}).format(Number(selected.price.amount))}</strong><button className="pdp-add" onClick={()=>void addFromGuide()} disabled={!ready||busy||selectionPending||!selected?.availableForSale}>{busy?'Adding…':selectionPending?'Updating…':selected?.availableForSale?'Add to bag':'Sold out'}</button></div>
   </footer>
  </dialog>
 </>;
}
