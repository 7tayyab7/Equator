import {useEffect,useRef,useState,type FormEvent} from 'react';
import {Link,useFetcher,useNavigate} from 'react-router';
import {responsiveImage} from '../lib/images';
import {displayProductTitle} from '../lib/product-helpers';
import type {SearchPreview,Suggestion} from '../routes/search-suggestions';
import {ArrowIcon} from './ArrowIcon';
import {Icon} from './Icon';

/** Shown before the shopper types: Equator's largest product categories. */
const POPULAR_SEARCHES=['Shirts','T-Shirts','Polos','Jeans','Pants','Jackets','Sweaters','Hoodies','Shorts','Kurta'];
const searchHref=(term:string)=>`/search?q=${encodeURIComponent(term)}`;
const money=(value:{amount:string;currencyCode:string})=>`${value.currencyCode} ${new Intl.NumberFormat('en-PK',{maximumFractionDigits:0}).format(Number(value.amount))}`;

/**
 * Header search: a large search field, then the latest collections, popular searches and new arrivals before typing; while typing,
 * suggested searches and collections on one side and matching products as a picture grid on the other.
 */
export function SearchPanel({onSearch}:{onSearch:()=>void}){
 const navigate=useNavigate(),input=useRef<HTMLInputElement>(null);
 const [text,setText]=useState('');const q=text.trim(),key=q.length>=2?q:'';
 const fetcher=useFetcher<SearchPreview>();
 useEffect(()=>{const timer=setTimeout(()=>void fetcher.load(`/resources/search-suggestions?q=${encodeURIComponent(key)}`),key?200:0);return()=>clearTimeout(timer);},[key]);
 const data=fetcher.data,fresh=data?.q===key,searching=!!key;
 function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();if(!q)return;void navigate(searchHref(q));onSearch();}
 return <div className="search-panel">
  <form className="search-bar" role="search" onSubmit={submit}>
   <Icon name="search"/>
   <label htmlFor="search-keyword" className="sr-only">Search products</label>
   <input ref={input} id="search-keyword" type="search" name="q" placeholder="Search shirts, jeans, jackets…" autoComplete="off" enterKeyHint="search" value={text} onChange={event=>setText(event.target.value)} autoFocus/>
   {text&&<button type="button" className="search-clear" onClick={()=>{setText('');input.current?.focus();}}>Clear</button>}
   <button type="submit" className="search-submit" aria-label="Submit search"><ArrowIcon/></button>
  </form>
  <div className="search-results" aria-live="polite" aria-busy={!fresh}>
   <div className="search-side">
    {!searching&&fresh&&data.collections.length>0&&<section><h3>Latest collections</h3><ul className="search-terms">{data.collections.map(c=><li key={c.handle}><Link to={`/collections/${c.handle}`}>{c.title}</Link></li>)}</ul></section>}
    {searching&&fresh&&data.queries.length>0&&<section><h3>Suggestions</h3><ul className="search-terms">{data.queries.map(term=><li key={term}><Link to={searchHref(term)}><Typed text={term} typed={q}/></Link></li>)}</ul></section>}
    {searching&&fresh&&data.collections.length>0&&<section><h3>Collections</h3><ul className="search-terms">{data.collections.map(c=><li key={c.handle}><Link to={`/collections/${c.handle}`}>{c.title}</Link></li>)}</ul></section>}
    {(!searching||fresh&&!data.queries.length&&!data.collections.length)&&<section><h3>Popular searches</h3><div className="search-chips">{POPULAR_SEARCHES.map(term=><Link key={term} to={searchHref(term)}>{term}</Link>)}</div></section>}
   </div>
   <section className="search-products">
    <header><h3>{searching?'Products':'New arrivals'}</h3>{searching?fresh&&data.products.length>0&&<Link className="search-all" to={searchHref(q)}>See all results<ArrowIcon/></Link>:<Link className="search-all" to="/collections/new-arrivals">View all<ArrowIcon/></Link>}</header>
    {!data?<ul className="search-grid is-loading" aria-hidden="true">{Array.from({length:5},(_,i)=><li key={i}><span/></li>)}</ul>
     :fresh&&!data.products.length?<p className="search-empty">No products found for “{q}”. Try another word, or pick one of the popular searches.</p>
     :<ul className={`search-grid${fresh?'':' is-stale'}`}>{data.products.map(product=><li key={product.handle}><ProductResult product={product}/></li>)}</ul>}
   </section>
  </div>
 </div>;
}

function ProductResult({product}:{product:Suggestion}){
 return <Link className="search-card" to={`/products/${product.handle}`}>
  <span className="search-card-image">{product.image&&<img {...responsiveImage(product.image,360,[180,270,360,540],'(max-width:850px) 45vw, 17vw')} alt="" loading="lazy" decoding="async"/>}</span>
  <span className="search-card-title">{displayProductTitle(product.title)}</span>
  <span className="search-card-price">{product.compareAt&&<del>{money(product.compareAt)}</del>}<strong>{money(product.price)}</strong></span>
 </Link>;
}

/** The typed part in regular weight, the suggested rest in bold. */
function Typed({text,typed}:{text:string;typed:string}){
 const at=text.toLowerCase().indexOf(typed.toLowerCase());
 if(at<0)return <b>{text}</b>;
 return <>{at>0&&<b>{text.slice(0,at)}</b>}<span>{text.slice(at,at+typed.length)}</span><b>{text.slice(at+typed.length)}</b></>;
}
