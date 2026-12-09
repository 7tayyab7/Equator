import type {Route} from './+types/search-suggestions';
import {environmentContext} from '../storefront.context';
import {requestStorefront} from '../lib/storefront.server';

type Money={amount:string;currencyCode:string};
export type Suggestion={handle:string;title:string;image:string|null;price:Money;compareAt:Money|null};
export type SearchPreview={q:string;products:Suggestion[];queries:string[];collections:{handle:string;title:string}[]};
type ProductNode={handle:string;title:string;featuredImage:{url:string}|null;priceRange:{minVariantPrice:Money};compareAtPriceRange:{minVariantPrice:Money}};

const productFields=`handle title featuredImage{url} priceRange{minVariantPrice{amount currencyCode}} compareAtPriceRange{minVariantPrice{amount currencyCode}}`;
const searchQuery=`query SearchSuggestions($q:String!) @inContext(country:PK,language:EN){predictiveSearch(query:$q,limit:10,limitScope:EACH,types:[PRODUCT,QUERY,COLLECTION],unavailableProducts:LAST){products{${productFields}} queries{text} collections{handle title}}}`;
const trendingQuery=`query SearchTrending @inContext(country:PK,language:EN){products(first:10,sortKey:BEST_SELLING,query:"available_for_sale:true"){nodes{${productFields}}}}`;

function toSuggestion(p:ProductNode):Suggestion{
 const price=p.priceRange.minVariantPrice,compare=p.compareAtPriceRange.minVariantPrice;
 return {handle:p.handle,title:p.title,image:p.featuredImage?.url||null,price,compareAt:Number(compare.amount)>Number(price.amount)?compare:null};
}

/** The header search panel: best sellers before typing; then Shopify predictive search (products, search terms, collections). */
export async function loader({request,context}:Route.LoaderArgs){
 const q=(new URL(request.url).searchParams.get('q')||'').trim().slice(0,100);
 const env=context.get(environmentContext);
 const empty:SearchPreview={q,products:[],queries:[],collections:[]};
 try{
  if(q.length<2){
   const data=await requestStorefront<{products:{nodes:ProductNode[]}}>(env,trendingQuery,{},request.signal);
   return Response.json({...empty,products:data.products.nodes.map(toSuggestion)} satisfies SearchPreview,{headers:{'Cache-Control':'public, max-age=300'}});
  }
  const data=await requestStorefront<{predictiveSearch:{products:ProductNode[];queries:{text:string}[];collections:{handle:string;title:string}[]}|null}>(env,searchQuery,{q},request.signal);
  const found=data.predictiveSearch;
  const queries=(found?.queries||[]).map(item=>item.text).filter(text=>text.toLowerCase()!==q.toLowerCase()).slice(0,5);
  // Several Shopify collections share a title (e.g. two "JACKETS"); list each title once.
  const seen=new Set<string>(),collections=(found?.collections||[]).filter(c=>{const title=c.title.trim().toLowerCase();if(seen.has(title))return false;seen.add(title);return true;}).slice(0,4);
  return Response.json({q,products:(found?.products||[]).map(toSuggestion),queries,collections} satisfies SearchPreview,{headers:{'Cache-Control':'public, max-age=60'}});
 }catch{return Response.json(empty,{headers:{'Cache-Control':'no-store'}});}
}
