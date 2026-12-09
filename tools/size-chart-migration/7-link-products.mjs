// Step 7 (writes to Shopify): sets each product's equator_redesign.size_charts
// metafield to the Shopify copies of the charts Kiwi showed for it, in the same
// order. Products without a Kiwi chart are left untouched. Safe to re-run.
// Usage: node tools/size-chart-migration/7-link-products.mjs
import {readFile, writeFile} from 'node:fs/promises';
import {admin, userErrors} from './shopify.mjs';

const out = name => new URL(`./out/${name}`, import.meta.url);
const mapping = JSON.parse(await readFile(out('kiwi-mapping.json'), 'utf8'));
const state = JSON.parse(await readFile(out('shopify-state.json'), 'utf8'));
state.linked ||= {};

const pending = mapping.filter(m => m.charts.length && state.linked[m.id] === undefined);
const missing = [...new Set(pending.flatMap(m => m.charts))].filter(id => !state.charts[id]);
if (missing.length) throw new Error(`Run step 6 first; charts not in Shopify yet: ${missing.join(', ')}`);

for (let i = 0; i < pending.length; i += 25) {
  const batch = pending.slice(i, i + 25);
  const result = admin(`mutation($metafields:[MetafieldsSetInput!]!){metafieldsSet(metafields:$metafields){metafields{ownerType} userErrors{field message code}}}`, {
    metafields: batch.map(m => ({ownerId: `gid://shopify/Product/${m.id}`, namespace: 'equator_redesign', key: 'size_charts', type: 'list.metaobject_reference', value: JSON.stringify(m.charts.map(id => state.charts[id]))})),
  }, {mutation: true}).metafieldsSet;
  userErrors(result, `metafieldsSet batch ${i / 25 + 1}`);
  for (const m of batch) state.linked[m.id] = m.charts.length;
  await writeFile(out('shopify-state.json'), JSON.stringify(state, null, 1));
  console.log(`${Math.min(i + 25, pending.length)}/${pending.length} products linked`);
}
console.log(`${Object.keys(state.linked).length} products have their size charts in Shopify`);
