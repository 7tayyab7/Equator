import type {Route} from './+types/search-suggestions';
import {environmentContext} from '../storefront.context';
import {requestStorefront} from '../lib/storefront.server';

type Money={amount:string;currencyCode:string};
export type Suggestion={handle:string;title:string;image:string|null;price:Money;compareAt:Money|null};
export type SearchPreview={q:string;products:Suggestion[];queries:string[];collections:{handle:string;title:string}[]};
type ProductNode={handle:string;title:string;featuredImage:{url:string}|null;priceRange:{minVariantPrice:Money};compareAtPriceRange:{minVariantPrice:Money}};

const productFields=`handle title featuredImage{url} priceRange{minVariantPrice{amount currencyCode}} compareAtPriceRange{minVariantPrice{amount currencyCode}}`;
const searchQuery=`query SearchSuggestions($q:String!) @inContext(country:PK,language:EN){predictiveSearch(query:$q,limit:10,limitScope:EACH,types:[PRODUCT,QUERY,COLLECTION],unavailableProducts:LAST){products{${productFields}} queries{text} collections{handle title}}}`;
// Before typing: the newest in-stock products from the New Arrivals collection (in the order the team sets there),
// and the most recently created collections that have products (Shopify IDs increase over time).
const latestQuery=`query SearchLatest @inContext(country:PK,language:EN){collection(handle:"new-arrivals"){products(first:10,sortKey:COLLECTION_DEFAULT,filters:[{available:true}]){nodes{${productFields}}}} collections(first:20,sortKey:ID,reverse:true){nodes{handle title products(first:1){nodes{id}}}}}`;
const LATEST_COLLECTIONS=6,NOT_A_NEW_COLLECTION=new Set(['clearance','new-arrivals']);

function toSuggestion(p:ProductNode):Suggestion{
 const price=p.priceRange.minVariantPrice,compare=p.compareAtPriceRange.minVariantPrice;
 return {handle:p.handle,title:p.title,image:p.featuredImage?.url||null,price,compareAt:Number(compare.amount)>Number(price.amount)?compare:null};
}

/** Several Shopify collections share a title (e.g. two "JACKETS"); list each title once. */
function uniqueTitles<T extends {title:string}>(list:T[]):T[]{
 const seen=new Set<string>();
 return list.filter(c=>{const title=c.title.trim().toLowerCase();if(seen.has(title))return false;seen.add(title);return true;});
}

/** The header search panel: new arrivals and the latest collections before typing; then Shopify predictive search (products, search terms, collections). */
export async function loader({request,context}:Route.LoaderArgs){
 const q=(new URL(request.url).searchParams.get('q')||'').trim().slice(0,100);
 const env=context.get(environmentContext);
 const empty:SearchPreview={q,products:[],queries:[],collections:[]};
 try{
  if(q.length<2){
   const data=await requestStorefront<{collection:{products:{nodes:ProductNode[]}}|null;collections:{nodes:{handle:string;title:string;products:{nodes:unknown[]}}[]}}>(env,latestQuery,{},request.signal);
   const collections=uniqueTitles(data.collections.nodes.filter(c=>c.products.nodes.length&&!NOT_A_NEW_COLLECTION.has(c.handle))).slice(0,LATEST_COLLECTIONS).map(({handle,title})=>({handle,title}));
   return Response.json({...empty,products:(data.collection?.products.nodes||[]).map(toSuggestion),collections} satisfies SearchPreview,{headers:{'Cache-Control':'public, max-age=300'}});
  }
  const data=await requestStorefront<{predictiveSearch:{products:ProductNode[];queries:{text:string}[];collections:{handle:string;title:string}[]}|null}>(env,searchQuery,{q},request.signal);
  const found=data.predictiveSearch;
  const queries=(found?.queries||[]).map(item=>item.text).filter(text=>text.toLowerCase()!==q.toLowerCase()).slice(0,5);
  const collections=uniqueTitles(found?.collections||[]).slice(0,4);
  return Response.json({q,products:(found?.products||[]).map(toSuggestion),queries,collections} satisfies SearchPreview,{headers:{'Cache-Control':'public, max-age=60'}});
 }catch{return Response.json(empty,{headers:{'Cache-Control':'no-store'}});}
}
