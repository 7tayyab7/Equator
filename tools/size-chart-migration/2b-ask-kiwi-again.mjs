// Step 2b (read-only): asks Kiwi again, patiently, only for products still
// recorded without a chart, and merges any charts found into the step 2 files.
// Usage: node tools/size-chart-migration/2b-ask-kiwi-again.mjs
import {readFile, writeFile} from 'node:fs/promises';

const out = name => new URL(`./out/${name}`, import.meta.url);
const read = async name => JSON.parse(await readFile(out(name), 'utf8'));
const products = Object.fromEntries((await read('products.json')).map(p => [p.id, p]));
const mapping = await read('kiwi-mapping.json'), charts = new Map((await read('kiwi-charts.json')).map(c => [c.id, c]));
const ROUNDS = Number(process.env.ROUNDS || 4), PAUSE_MS = Number(process.env.PAUSE_MS || 120000), WORKERS = 4;

const ask = async p => {
  const params = new URLSearchParams({shop: 'equatorstores.myshopify.com', product: p.id, title: p.title, tags: p.tags.join(','),
    sku: p.sku, vendor: p.vendor, collections: p.collections.join(','), cacheSettingsUpdateAt: '2022-11-12T15:51:54.000Z', settingsVersion: '19'});
  try {
    const response = await fetch(`https://app.kiwisizing.com/api/getSizingChart?${params}`, {headers: {Origin: 'https://equatorstores.com'}});
    return response.ok ? (await response.json()).sizings || [] : [];
  } catch {return [];}
};

let pending = mapping.filter(m => !m.charts.length);
for (let round = 1; round <= ROUNDS && pending.length; round++) {
  await new Promise(r => setTimeout(r, PAUSE_MS));
  const queue = [...pending], empty = [];
  await Promise.all(Array.from({length: WORKERS}, async () => {
    for (let m; (m = queue.shift());) {
      const sizings = await ask(products[m.id]);
      if (sizings.length) {m.charts = sizings.map(s => s.id); for (const s of sizings) if (!charts.has(s.id)) charts.set(s.id, s);}
      else empty.push(m);
    }
  }));
  console.log(`extra round ${round}: ${pending.length - empty.length} more found, ${empty.length} still empty`);
  pending = empty;
  await writeFile(out('kiwi-mapping.json'), JSON.stringify(mapping, null, 1));
  await writeFile(out('kiwi-charts.json'), JSON.stringify([...charts.values()], null, 1));
}
console.log(`${charts.size} distinct charts; ${mapping.filter(m => m.charts.length).length}/${mapping.length} products have charts`);
