// Step 1 of the Kiwi → Shopify size chart migration (read-only).
// Lists every product the storefront sells, with the fields Kiwi matches on.
// Usage: node --env-file=.env tools/size-chart-migration/1-list-products.mjs
import {mkdir, writeFile} from 'node:fs/promises';

const domain = process.env.PUBLIC_STORE_DOMAIN, token = process.env.PUBLIC_STOREFRONT_API_TOKEN;
if (!domain || !token) throw new Error('PUBLIC_STORE_DOMAIN and PUBLIC_STOREFRONT_API_TOKEN are required');
const query = `query($after:String){products(first:100,after:$after){pageInfo{hasNextPage endCursor}nodes{
 id handle title vendor productType tags
 variants(first:1){nodes{id sku}}
 collections(first:100){nodes{id}}
}}}`;

const products = [];
let after = null;
do {
  const response = await fetch(`https://${domain}/api/2025-07/graphql.json`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'X-Shopify-Storefront-Access-Token': token},
    body: JSON.stringify({query, variables: {after}}),
  });
  const {data, errors} = await response.json();
  if (errors) throw new Error(JSON.stringify(errors));
  for (const p of data.products.nodes) products.push({
    id: p.id.split('/').pop(), handle: p.handle, title: p.title, vendor: p.vendor, type: p.productType, tags: p.tags,
    variant: p.variants.nodes[0]?.id.split('/').pop() || '', sku: p.variants.nodes[0]?.sku || '',
    collections: p.collections.nodes.map(c => c.id.split('/').pop()),
  });
  after = data.products.pageInfo.hasNextPage ? data.products.pageInfo.endCursor : null;
} while (after);

await mkdir(new URL('./out/', import.meta.url), {recursive: true});
await writeFile(new URL('./out/products.json', import.meta.url), JSON.stringify(products, null, 1));
console.log(`${products.length} products saved to out/products.json`);
