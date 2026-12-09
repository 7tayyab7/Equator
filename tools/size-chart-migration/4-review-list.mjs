// Step 4 (local only): writes the product → chart list for review in Excel,
// plus a few products Kiwi reports without a chart, for a manual check.
// Usage: node tools/size-chart-migration/4-review-list.mjs
import {readFile, writeFile} from 'node:fs/promises';

const out = name => new URL(`./out/${name}`, import.meta.url);
const read = async name => JSON.parse(await readFile(out(name), 'utf8'));
const products = Object.fromEntries((await read('products.json')).map(p => [p.id, p]));
const charts = Object.fromEntries((await read('charts-summary.json')).map(c => [c.id, c]));
const mapping = await read('kiwi-mapping.json');

const cell = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
const link = handle => `https://equatorstores.com/products/${handle}`;
const rows = [['Product', 'Type', 'Link', 'Number of charts', 'Chart 1', 'Chart 2', 'Chart images']];
for (const m of mapping) {
  const p = products[m.id], names = m.charts.map(id => `${charts[id].name} (#${id})`);
  rows.push([p.title, p.type, link(p.handle), m.charts.length, names[0] || 'NO CHART', names[1] || '', m.charts.reduce((n, id) => n + charts[id].images.length, 0)]);
}
await writeFile(out('size-chart-review.csv'), '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n'));

const chartRows = [['Chart', 'Kiwi ID', 'Images', 'Products using it', 'Example product']];
for (const c of Object.values(charts)) chartRows.push([c.name, c.id, c.images.length, c.productCount, c.exampleProduct ? link(c.exampleProduct) : '']);
await writeFile(out('size-charts-list.csv'), '﻿' + chartRows.map(r => r.map(cell).join(',')).join('\r\n'));

// One chartless product per common type, so the manual check covers variety.
const chartless = mapping.filter(m => !m.charts.length).map(m => products[m.id]);
const samples = [], seen = new Set();
for (const p of chartless) if (!seen.has(p.type) && samples.length < 6) {seen.add(p.type); samples.push(`${p.type || '(no type)'}: ${p.title} ${link(p.handle)}`);}
console.log(`${mapping.length} products, ${mapping.length - chartless.length} with charts, ${chartless.length} without`);
console.log(samples.join('\n'));
