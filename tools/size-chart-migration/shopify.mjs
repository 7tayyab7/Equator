// Runs an Admin GraphQL operation on the store through the Shopify CLI
// (`shopify store execute`), which uses the store auth already granted.
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const STORE = 'equatorstores.myshopify.com';

export function admin(query, variables = {}, {mutation = false} = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'equator-admin-'));
  try {
    writeFileSync(join(dir, 'q.graphql'), query);
    writeFileSync(join(dir, 'v.json'), JSON.stringify(variables));
    const args = ['shopify', 'store', 'execute', '--store', STORE, '--query-file', join(dir, 'q.graphql'), '--variable-file', join(dir, 'v.json'), '--output-file', join(dir, 'out.json'), '--no-color'];
    if (mutation) args.push('--allow-mutations');
    execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', args, {stdio: ['ignore', 'pipe', 'pipe'], env: {...process.env, OPT_OUT_INSTRUMENTATION: 'true'}, shell: process.platform === 'win32'});
    return JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8'));
  } catch (error) {
    throw new Error(`Admin operation failed: ${error.stderr?.toString() || error.message}`);
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
}

export const userErrors = (payload, label) => {
  if (payload?.userErrors?.length) throw new Error(`${label}: ${JSON.stringify(payload.userErrors)}`);
};
