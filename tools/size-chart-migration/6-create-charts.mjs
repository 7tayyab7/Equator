// Step 6 (writes to Shopify): uploads each Kiwi chart's images to Shopify Files
// and creates one equator_size_chart metaobject per chart. Safe to re-run:
// progress is kept in out/shopify-state.json and charts are upserted by handle.
// Usage: node tools/size-chart-migration/6-create-charts.mjs
import {readFile, writeFile} from 'node:fs/promises';
import {admin, userErrors} from './shopify.mjs';

const out = name => new URL(`./out/${name}`, import.meta.url);
const charts = JSON.parse(await readFile(out('charts-summary.json'), 'utf8'));
let state = {files: {}, charts: {}};
try {state = JSON.parse(await readFile(out('shopify-state.json'), 'utf8'));} catch {}
const save = () => writeFile(out('shopify-state.json'), JSON.stringify(state, null, 1));

const chartName = chart => chart.name === 'Untitled' ? `Untitled (Kiwi ${chart.id})` : chart.name;

for (const chart of charts) {
  // 1. Upload any images not uploaded yet. Kiwi's CDN labels its JPEGs as
  // application/octet-stream, which Shopify refuses to fetch, so the local
  // copies saved in step 3 are uploaded through a staged upload instead.
  const missing = chart.images.filter(image => !state.files[image.url]);
  if (missing.length) {
    const files = missing.map(image => {
      const index = chart.images.indexOf(image) + 1, extension = image.file.split('.').pop();
      return {image, filename: `size-chart-kiwi-${chart.id}-${index}.${extension === 'jpeg' ? 'jpg' : extension}`};
    });
    const sizes = await Promise.all(files.map(async ({image}) => (await readFile(out(image.file))).length));
    const staged = admin(`mutation($input:[StagedUploadInput!]!){stagedUploadsCreate(input:$input){stagedTargets{url resourceUrl parameters{name value}} userErrors{field message}}}`, {
      input: files.map(({filename}, i) => ({resource: 'IMAGE', filename, mimeType: 'image/jpeg', httpMethod: 'POST', fileSize: String(sizes[i])})),
    }, {mutation: true}).stagedUploadsCreate;
    userErrors(staged, `stagedUploadsCreate ${chart.id}`);
    for (const [i, target] of staged.stagedTargets.entries()) {
      const form = new FormData();
      for (const {name, value} of target.parameters) form.append(name, value);
      form.append('file', new Blob([await readFile(out(files[i].image.file))], {type: 'image/jpeg'}), files[i].filename);
      const upload = await fetch(target.url, {method: 'POST', body: form});
      if (!upload.ok) throw new Error(`Upload failed for ${files[i].filename}: HTTP ${upload.status} ${await upload.text()}`);
    }
    const result = admin(`mutation($files:[FileCreateInput!]!){fileCreate(files:$files){files{id} userErrors{field message code}}}`, {
      files: staged.stagedTargets.map((target, i) => ({contentType: 'IMAGE', originalSource: target.resourceUrl, alt: `${chartName(chart)} size chart`, filename: files[i].filename, duplicateResolutionMode: 'APPEND_UUID'})),
    }, {mutation: true}).fileCreate;
    userErrors(result, `fileCreate ${chart.id}`);
    missing.forEach((image, i) => {state.files[image.url] = result.files[i].id;});
    await save();
  }
  const fileIDs = chart.images.map(image => state.files[image.url]);

  // 2. Wait until Shopify has processed the images.
  for (let attempt = 0; ; attempt++) {
    const {nodes} = admin(`query($ids:[ID!]!){nodes(ids:$ids){...on MediaImage{id fileStatus fileErrors{message}}}}`, {ids: fileIDs});
    if (nodes.some(node => node?.fileStatus === 'FAILED')) throw new Error(`Image failed for chart ${chart.id}: ${JSON.stringify(nodes)}`);
    if (nodes.every(node => node?.fileStatus === 'READY')) break;
    if (attempt > 20) throw new Error(`Images still processing for chart ${chart.id}`);
    await new Promise(r => setTimeout(r, 3000));
  }

  // 3. Create or update the chart itself.
  const result = admin(`mutation($handle:MetaobjectHandleInput!,$metaobject:MetaobjectUpsertInput!){metaobjectUpsert(handle:$handle,metaobject:$metaobject){metaobject{id handle} userErrors{field message code}}}`, {
    handle: {type: 'equator_size_chart', handle: `kiwi-${chart.id}`},
    metaobject: {fields: [
      {key: 'name', value: chartName(chart)},
      {key: 'images', value: JSON.stringify(fileIDs)},
      {key: 'kiwi_id', value: String(chart.id)},
    ]},
  }, {mutation: true}).metaobjectUpsert;
  userErrors(result, `metaobjectUpsert ${chart.id}`);
  state.charts[chart.id] = result.metaobject.id;
  await save();
  console.log(`${chartName(chart)}: ${fileIDs.length} image(s) -> ${result.metaobject.id}`);
}
console.log(`${Object.keys(state.charts).length} charts and ${Object.keys(state.files).length} images in Shopify`);
