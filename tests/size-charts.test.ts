import assert from 'node:assert/strict';
import test from 'node:test';
import {readSizeCharts} from '../app/lib/size-charts.ts';

const image = (url: string) => ({image: {url, width: 1000, height: 1400, altText: null}});
const chart = (id: string, name: string | null, images: unknown[]) => ({id, name: name === null ? null : {value: name}, images: {references: {nodes: images}}});

test('a product with no size chart field gets no charts', () => {
  assert.deepEqual(readSizeCharts(null), []);
  assert.deepEqual(readSizeCharts(undefined), []);
  assert.deepEqual(readSizeCharts({references: null}), []);
});

test('charts keep the product order and each chart keeps its image order', () => {
  const charts = readSizeCharts({references: {nodes: [
    chart('gid://shopify/Metaobject/2', 'Tees', [image('https://cdn.shopify.com/a.jpg'), image('https://cdn.shopify.com/b.jpg')]),
    chart('gid://shopify/Metaobject/1', 'Polos', [image('https://cdn.shopify.com/c.jpg')]),
  ]}} as never);
  assert.deepEqual(charts.map(value => value.name), ['Tees', 'Polos']);
  assert.deepEqual(charts[0].images.map(value => value.url), ['https://cdn.shopify.com/a.jpg', 'https://cdn.shopify.com/b.jpg']);
});

test('charts without usable images, and malformed entries, are skipped instead of breaking the page', () => {
  const charts = readSizeCharts({references: {nodes: [
    null,
    {name: {value: 'No id'}},
    chart('gid://shopify/Metaobject/3', 'Empty', []),
    chart('gid://shopify/Metaobject/4', 'Broken image', [{image: null}, {image: {url: '', width: 10, height: 10, altText: null}}, {image: {url: 'https://cdn.shopify.com/z.jpg', width: 0, height: 0, altText: null}}]),
    chart('gid://shopify/Metaobject/5', '  ', [image('https://cdn.shopify.com/d.jpg')]),
  ]}} as never);
  assert.equal(charts.length, 1);
  assert.equal(charts[0].name, 'Size chart');
});
