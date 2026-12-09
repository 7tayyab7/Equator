// Step 2 of the Kiwi → Shopify size chart migration (read-only).
// Asks Kiwi which charts each product shows. Kiwi answers "no chart" for a
// while when it has not served a product recently, so products that come back
// empty are asked again in later rounds before being recorded as chartless.
// Usage: node tools/size-chart-migration/2-ask-kiwi.mjs
import {readFile, writeFile} from 'node:fs/promises';

const out = name => new URL(`./out/${name}`, import.meta.url);
const products = JSON.parse(await readFile(out('products.json'), 'utf8'));
const ROUNDS = Number(process.env.ROUNDS || 5), PAUSE_MS = Number(process.env.PAUSE_MS || 45000), WORKERS = 8;

const charts = new Map(), found = new Map();
const ask = async p => {
  const params = new URLSearchParams({shop: 'equatorstores.myshopify.com', product: p.id, title: p.title, tags: p.tags.join(','),
    sku: p.sku, vendor: p.vendor, collections: p.collections.join(','), cacheSettingsUpdateAt: '2022-11-12T15:51:54.000Z', settingsVersion: '19'});
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(`https://app.kiwisizing.com/api/getSizingChart?${params}`, {headers: {Origin: 'https://equatorstores.com'}});
      if (response.ok) return (await response.json()).sizings || [];
    } catch {}
    await new Promise(r => setTimeout(r, 1000));
  }
  return null; // network failure: ask again next round
};

let pending = products;
for (let round = 1; round <= ROUNDS && pending.length; round++) {
  if (round > 1) await new Promise(r => setTimeout(r, PAUSE_MS));
  const queue = [...pending], empty = [];
  await Promise.all(Array.from({length: WORKERS}, async () => {
    for (let p; (p = queue.shift());) {
      const sizings = await ask(p);
      if (sizings?.length) {
        found.set(p.id, sizings.map(s => s.id));
        for (const s of sizings) if (!charts.has(s.id)) charts.set(s.id, s);
      } else empty.push(p);
    }
  }));
  console.log(`round ${round}: ${found.size} products with charts, ${empty.length} still empty`);
  pending = empty;
}

const mapping = products.map(p => ({id: p.id, handle: p.handle, title: p.title, charts: found.get(p.id) || []}));
await writeFile(out('kiwi-mapping.json'), JSON.stringify(mapping, null, 1));
await writeFile(out('kiwi-charts.json'), JSON.stringify([...charts.values()], null, 1));
console.log(`${charts.size} distinct charts; ${mapping.filter(m => m.charts.length).length}/${products.length} products have charts`);
