import { describe, expect, it } from 'vitest';
import { issueConfirmationToken } from '../src/confirm.js';
import { store } from '../src/data.js';
import { handle, type Env } from '../src/index.js';

const SECRET = 'test-secret-test-secret-test-secret-123';
const env: Env = { CONFIRM_SECRET: SECRET, ALLOWED_ORIGINS: 'https://shop.example' };

let nextId = 1;
async function rpc(method: string, params?: unknown, headers: Record<string, string> = {}, e: Env = env) {
  const res = await handle(
    new Request('https://worker.test/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
      body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params }),
    }),
    e,
  );
  return { res, body: (await res.json()) as any };
}

async function call(name: string, args: Record<string, unknown>, e: Env = env) {
  const { body } = await rpc('tools/call', { name, arguments: args }, {}, e);
  const result = body.result;
  const text = result.content[0].text as string;
  return { isError: Boolean(result.isError), text, data: result.isError ? undefined : JSON.parse(text) };
}

describe('transport', () => {
  it('lists the four tools with read/write annotations', async () => {
    const { body } = await rpc('tools/list');
    const tools = body.result.tools as { name: string; annotations: { readOnlyHint: boolean } }[];
    expect(tools.map((t) => t.name).sort()).toEqual(['cancel_order', 'check_availability', 'get_order_status', 'search_products']);
    expect(Object.fromEntries(tools.map((t) => [t.name, t.annotations.readOnlyHint]))).toEqual({
      search_products: true, check_availability: true, get_order_status: true, cancel_order: false,
    });
  });

  it('rejects an origin that is not allowed and answers preflight for one that is', async () => {
    const bad = await handle(new Request('https://worker.test/mcp', { method: 'POST', headers: { origin: 'https://evil.example' }, body: '{}' }), env);
    expect(bad.status).toBe(403);
    const pre = await handle(
      new Request('https://worker.test/mcp', { method: 'OPTIONS', headers: { origin: 'https://shop.example', 'access-control-request-headers': 'content-type,mcp-method' } }),
      env,
    );
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-origin')).toBe('https://shop.example');
    expect(pre.headers.get('access-control-allow-headers')).toBe('content-type,mcp-method');
  });

  it('adds CORS headers to MCP responses and refuses GET', async () => {
    const { res } = await rpc('tools/list', undefined, { origin: 'https://shop.example' });
    expect(res.headers.get('access-control-allow-origin')).toBe('https://shop.example');
    const get = await handle(new Request('https://worker.test/mcp'), env);
    expect(get.status).toBe(405);
  });
});

describe('read tools', () => {
  it('searches by keyword, category and price', async () => {
    const { data } = await call('search_products', { query: 'wireless headphones', in_stock_only: true });
    expect(data.products.map((p: any) => p.id)).toEqual(['p-100']);
    const none = await call('search_products', { query: 'wireless earbuds', in_stock_only: true });
    expect(none.data.count).toBe(0);
    const cheap = await call('search_products', { category: 'accessories', max_price: 40 });
    expect(cheap.data.products.map((p: any) => p.id)).toEqual(['p-106', 'p-107']);
  });

  it('checks availability', async () => {
    expect((await call('check_availability', { product_id: 'p-102' })).data.can_fulfill).toBe(false);
    expect((await call('check_availability', { product_id: 'p-105', quantity: 5 })).data.can_fulfill).toBe(false);
    expect((await call('check_availability', { product_id: 'p-100', quantity: 2 })).data.can_fulfill).toBe(true);
    expect((await call('check_availability', { product_id: 'nope' })).isError).toBe(true);
  });

  it('requires the email on the order', async () => {
    expect((await call('get_order_status', { order_id: 'ORD-1002', email: 'alex@example.com' })).data.tracking_number).toBe('TP-778120-US');
    expect((await call('get_order_status', { order_id: 'ORD-1002', email: 'sam@example.com' })).isError).toBe(true);
  });
});

describe('cancel_order confirmation', () => {
  const args = { order_id: 'ORD-1001', email: 'alex@example.com' };

  it('does not mutate on step 1, rejects bad tokens, and cancels only with a valid token', async () => {
    const stockBefore = store.findProduct('p-100')!.stock;

    const step1 = await call('cancel_order', args);
    expect(step1.data.status).toBe('confirmation_required');
    expect(store.findOrder('ORD-1001', args.email)!.status).toBe('processing');

    const forged = await call('cancel_order', { ...args, confirmation_token: `${Date.now() + 60000}.AAAA` });
    expect(forged.isError).toBe(true);
    expect(store.findOrder('ORD-1001', args.email)!.status).toBe('processing');

    // A valid token for a different order does not unlock this one.
    const other = await issueConfirmationToken(SECRET, 'ORD-1004', 'sam@example.com');
    expect((await call('cancel_order', { ...args, confirmation_token: other.token })).isError).toBe(true);

    // Expired token.
    const old = await issueConfirmationToken(SECRET, 'ORD-1001', args.email, Date.now() - 10 * 60_000);
    const expired = await call('cancel_order', { ...args, confirmation_token: old.token });
    expect(expired.text).toContain('expired');
    expect(store.findOrder('ORD-1001', args.email)!.status).toBe('processing');

    const done = await call('cancel_order', { ...args, confirmation_token: step1.data.confirmation_token });
    expect(done.data.status).toBe('cancelled');
    expect(store.findOrder('ORD-1001', args.email)!.status).toBe('cancelled');
    expect(store.findProduct('p-100')!.stock).toBe(stockBefore + 1);

    expect((await call('cancel_order', args)).data.status).toBe('already_cancelled');
  });

  it('refuses shipped orders and wrong emails', async () => {
    expect((await call('cancel_order', { order_id: 'ORD-1002', email: 'alex@example.com' })).text).toContain('shipped');
    expect((await call('cancel_order', { order_id: 'ORD-1004', email: 'alex@example.com' })).isError).toBe(true);
  });

  it('fails closed without a secret', async () => {
    const r = await call('cancel_order', { order_id: 'ORD-1004', email: 'sam@example.com' }, { ALLOWED_ORIGINS: '' });
    expect(r.isError).toBe(true);
    expect(store.findOrder('ORD-1004', 'sam@example.com')!.status).toBe('processing');
  });
});
