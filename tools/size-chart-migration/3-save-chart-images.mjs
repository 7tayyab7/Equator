// Step 3 (read-only on Kiwi): saves every Kiwi chart image locally, in order,
// and writes a summary of each chart with how many products use it.
// Usage: node tools/size-chart-migration/3-save-chart-images.mjs
import {mkdir, readFile, writeFile, access} from 'node:fs/promises';

const out = name => new URL(`./out/${name}`, import.meta.url);
const charts = JSON.parse(await readFile(out('kiwi-charts.json'), 'utf8'));
const mapping = JSON.parse(await readFile(out('kiwi-mapping.json'), 'utf8'));
await mkdir(out('images/'), {recursive: true});

const summary = [];
for (const chart of charts) {
  const urls = (chart.layout?.data || []).filter(block => block.type === 6 && block.data?.url).map(block => block.data.url);
  const images = [];
  for (const [index, url] of urls.entries()) {
    const extension = (new URL(url).pathname.match(/\.(\w+)$/)?.[1] || 'jpg').toLowerCase();
    const file = `images/${chart.id}-${index + 1}.${extension}`;
    try {await access(out(file));} catch {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
      await writeFile(out(file), Buffer.from(await response.arrayBuffer()));
    }
    images.push({file, url});
  }
  const products = mapping.filter(m => m.charts.includes(chart.id));
  summary.push({id: chart.id, name: chart.name.trim() || 'Untitled', images, productCount: products.length, exampleProduct: products[0]?.handle || null});
}
summary.sort((a, b) => b.productCount - a.productCount);
await writeFile(out('charts-summary.json'), JSON.stringify(summary, null, 1));
console.log(summary.map(c => `${c.productCount}\t${c.images.length} img\t${c.name} (#${c.id})`).join('\n'));
