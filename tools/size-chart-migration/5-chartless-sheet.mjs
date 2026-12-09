// Step 5 (local only): an Excel sheet of the products Kiwi has no chart for,
// so the team can assign charts by hand once charts live in Shopify.
// Writes a minimal .xlsx with no dependencies.
// Usage: node tools/size-chart-migration/5-chartless-sheet.mjs
import {readFile, writeFile} from 'node:fs/promises';
import {crc32, deflateRawSync} from 'node:zlib';

const out = name => new URL(`./out/${name}`, import.meta.url);
const read = async name => JSON.parse(await readFile(out(name), 'utf8'));
const products = Object.fromEntries((await read('products.json')).map(p => [p.id, p]));
const mapping = await read('kiwi-mapping.json');

const chartless = mapping.filter(m => !m.charts.length).map(m => products[m.id])
  .sort((a, b) => (a.type || '~').localeCompare(b.type || '~') || a.title.localeCompare(b.title));
const rows = [
  ['#', 'Product', 'Product type', 'SKU (first size)', 'Website link', 'Shopify admin link', 'Size chart to assign'],
  ...chartless.map((p, i) => [i + 1, p.title, p.type || '(no type)', p.sku, `https://equatorstores.com/products/${p.handle}`, `https://admin.shopify.com/store/equatorstores/products/${p.id}`, '']),
];

const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const col = i => String.fromCharCode(65 + i);
const sheetRows = rows.map((row, r) => `<row r="${r + 1}">${row.map((v, c) => typeof v === 'number'
  ? `<c r="${col(c)}${r + 1}"${r === 0 ? ' s="1"' : ''}><v>${v}</v></c>`
  : `<c r="${col(c)}${r + 1}" t="inlineStr"${r === 0 ? ' s="1"' : ''}><is><t>${xml(v)}</t></is></c>`).join('')}</row>`).join('');
const files = {
  '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
  '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Products without chart" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  'xl/styles.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`,
  'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="6" customWidth="1"/><col min="2" max="2" width="38" customWidth="1"/><col min="3" max="3" width="20" customWidth="1"/><col min="4" max="4" width="24" customWidth="1"/><col min="5" max="6" width="62" customWidth="1"/><col min="7" max="7" width="28" customWidth="1"/></cols><sheetData>${sheetRows}</sheetData><autoFilter ref="A1:G${rows.length}"/></worksheet>`,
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
console.log(`${chartless.length} products written to out/products-without-size-chart.xlsx`);
