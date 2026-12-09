// Step 5 (local only): an Excel workbook for the team, so they can assign
// charts by hand to the products Kiwi has no chart for. Sheets:
//  1. the products without a chart (with a suggestion from same-type products)
//  2. the size charts that exist in Shopify to choose from
//  3. how to add a chart to a product in Shopify admin
// Writes a minimal .xlsx with no dependencies.
// Usage: node tools/size-chart-migration/5-chartless-sheet.mjs
import {readFile, writeFile} from 'node:fs/promises';
import {crc32, deflateRawSync} from 'node:zlib';

const out = name => new URL(`./out/${name}`, import.meta.url);
const read = async name => JSON.parse(await readFile(out(name), 'utf8'));
const products = Object.fromEntries((await read('products.json')).map(p => [p.id, p]));
const mapping = await read('kiwi-mapping.json');
const charts = Object.fromEntries((await read('charts-summary.json')).map(c => [c.id, c]));
const chartName = c => c.name === 'Untitled' ? `Untitled (Kiwi ${c.id})` : c.name;
const site = handle => `https://equatorstores.com/products/${handle}`;

// For each product type, the charts other products of that type use most.
const byType = {};
for (const m of mapping) for (const id of m.charts) {
  const type = products[m.id].type || '(no type)';
  (byType[type] ||= {})[id] = (byType[type][id] || 0) + 1;
}
const suggestion = type => {
  const used = Object.entries(byType[type] || {}).sort((a, b) => b[1] - a[1]).slice(0, 2);
  return used.length ? used.map(([id, n]) => `${chartName(charts[id])} (${n} ${type} products)`).join(' / ') : `No ${type} product has a chart yet - a new chart may be needed`;
};

const chartless = mapping.filter(m => !m.charts.length).map(m => products[m.id])
  .sort((a, b) => (a.type || '~').localeCompare(b.type || '~') || a.title.localeCompare(b.title));
const sheets = [
  {name: 'Products without chart', widths: [6, 36, 18, 24, 58, 62, 40, 60, 28], rows: [
    ['#', 'Product', 'Product type', 'SKU (first size)', 'Website link', 'Shopify admin link', 'Why it has no chart', 'Suggestion: charts used by the same product type', 'Size chart to assign'],
    ...chartless.map((p, i) => [i + 1, p.title, p.type || '(no type)', p.sku, site(p.handle), `https://admin.shopify.com/store/equatorstores/products/${p.id}`,
      'No Kiwi chart rule (tag, collection or product list) included this product', suggestion(p.type || '(no type)'), '']),
  ]},
  {name: 'Available size charts', widths: [40, 10, 18, 62], rows: [
    ['Size chart name (as shown in Shopify)', 'Images', 'Products using it', 'Example product'],
    ...Object.values(charts).sort((a, b) => b.productCount - a.productCount).map(c => [chartName(c), c.images.length, c.productCount, c.exampleProduct ? site(c.exampleProduct) : '']),
  ]},
  {name: 'How to add a chart', widths: [110], rows: [
    ['How to add a size chart to a product (Shopify admin)'],
    ['1. Open the product: click its "Shopify admin link" in the first sheet (or Products > search the product).'],
    ['2. Scroll down to the "Metafields" section and click the "Size charts" field.'],
    ['3. Choose the chart (see the "Available size charts" sheet). A product can have 1 or 2 charts; they show in the order you pick them.'],
    ['4. Click Save. The chart shows in the product\'s "Size guide" on the website straight away.'],
    [''],
    ['If no existing chart fits (for example jeans):'],
    ['1. Go to Content > Metaobjects > Size chart > Add entry.'],
    ['2. Enter a Name (for example "Jeans") and upload the chart image(s) under Images. Leave "Kiwi chart ID" empty.'],
    ['3. Save, then pick this new chart on the products as in steps 1-4 above.'],
    [''],
    ['To change a chart for every product that uses it: edit that chart under Content > Metaobjects > Size chart; all its products update.'],
  ]},
];

const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const col = i => String.fromCharCode(65 + i);
const sheetXML = ({rows, widths}) => {
  const body = rows.map((row, r) => `<row r="${r + 1}">${row.map((v, c) => typeof v === 'number'
    ? `<c r="${col(c)}${r + 1}"${r === 0 ? ' s="1"' : ''}><v>${v}</v></c>`
    : `<c r="${col(c)}${r + 1}" t="inlineStr"${r === 0 ? ' s="1"' : ''}><is><t xml:space="preserve">${xml(v)}</t></is></c>`).join('')}</row>`).join('');
  const filter = widths.length > 1 ? `<autoFilter ref="A1:${col(widths.length - 1)}${rows.length}"/>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${body}</sheetData>${filter}</worksheet>`;
};
const files = {
  '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
  '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  'xl/styles.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`,
  ...Object.fromEntries(sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXML(s)])),
};

// Minimal ZIP writer (deflate), enough for an .xlsx package.
const parts = [], central = [];
let offset = 0;
for (const [name, text] of Object.entries(files)) {
  const data = Buffer.from(text), packed = deflateRawSync(data), nameBytes = Buffer.from(name), crc = crc32(data);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8);
  local.writeUInt32LE(crc, 14); local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nameBytes.length, 26);
  const entry = Buffer.alloc(46); entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6); entry.writeUInt16LE(8, 10);
  entry.writeUInt32LE(crc, 16); entry.writeUInt32LE(packed.length, 20); entry.writeUInt32LE(data.length, 24); entry.writeUInt16LE(nameBytes.length, 28); entry.writeUInt32LE(offset, 42);
  parts.push(local, nameBytes, packed); central.push(entry, nameBytes);
  offset += 30 + nameBytes.length + packed.length;
}
const centralSize = central.reduce((n, b) => n + b.length, 0), end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10);
end.writeUInt32LE(centralSize, 12); end.writeUInt32LE(offset, 16);
await writeFile(out('products-without-size-chart.xlsx'), Buffer.concat([...parts, ...central, end]));
console.log(`${chartless.length} products, ${Object.keys(charts).length} charts written to out/products-without-size-chart.xlsx`);
