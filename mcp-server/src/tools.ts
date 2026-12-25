import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { CONFIRM_TTL_MS, issueConfirmationToken, verifyConfirmationToken } from './confirm.js';
import type { Store } from './data.js';

export type ToolContext = { store: Store; confirmSecret: string | undefined };

const json = (value: unknown): CallToolResult => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });
const fail = (message: string): CallToolResult => ({ isError: true, content: [{ type: 'text', text: message }] });

const orderId = z.string().trim().min(1).max(32).describe('Order id, for example ORD-1001.');
const email = z.string().trim().email().max(254).describe('Email address on the order.');

export function createServer(ctx: ToolContext): McpServer {
  const { store } = ctx;
  const server = new McpServer({ name: 'tensorpass-demo-store', version: '0.1.0' });

  server.registerTool(
    'search_products',
    {
      title: 'Search products',
      description:
        'Search the store catalog by keyword, category or maximum price. Returns matching products with id, price and stock level. Call this before recommending a product.',
      inputSchema: {
        query: z.string().trim().max(100).optional().describe('Keywords, for example "wireless headphones".'),
        category: z.enum(['audio', 'wearables', 'home', 'accessories']).optional(),
        max_price: z.number().positive().max(100000).optional().describe('Maximum price in USD.'),
        in_stock_only: z.boolean().optional().describe('Only return products that are in stock.'),
        limit: z.number().int().min(1).max(20).optional().describe('Maximum results. Default 5.'),
      },
      annotations: { title: 'Search products', readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ query, category, max_price, in_stock_only, limit }) => {
      const products = store.searchProducts({
        query,
        category,
        maxPrice: max_price,
        inStockOnly: in_stock_only,
        limit: limit ?? 5,
      });
      return json({
        count: products.length,
        products: products.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          price: p.price,
          currency: p.currency,
          description: p.description,
          in_stock: p.stock > 0,
        })),
      });
    },
  );

  server.registerTool(
    'check_availability',
    {
      title: 'Check availability',
      description: 'Check whether a product is in stock for a given quantity. Use the product id from search_products.',
      inputSchema: {
        product_id: z.string().trim().min(1).max(32).describe('Product id, for example p-100.'),
        quantity: z.number().int().min(1).max(100).optional().describe('Units wanted. Default 1.'),
      },
      annotations: { title: 'Check availability', readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ product_id, quantity }) => {
      const product = store.findProduct(product_id);
      if (!product) return fail(`No product with id ${product_id}.`);
      const wanted = quantity ?? 1;
      const available = product.stock >= wanted;
      return json({
        product_id: product.id,
        name: product.name,
        requested: wanted,
        units_in_stock: product.stock,
        can_fulfill: available,
        estimated_ship: available ? '1-2 business days' : product.stock > 0 ? 'Partial stock only' : 'Out of stock, restock expected in 2 weeks',
      });
    },
  );

  server.registerTool(
    'get_order_status',
    {
      title: 'Get order status',
      description: 'Look up an order by order id and the email address on the order. Returns status, items, total and tracking number.',
      inputSchema: { order_id: orderId, email },
      annotations: { title: 'Get order status', readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ order_id, email }) => {
      const order = store.findOrder(order_id, email);
      // The same message for a wrong id and a wrong email, so the tool does not reveal which orders exist.
      if (!order) return fail('No order matches that order id and email.');
      return json({
        order_id: order.id,
        status: order.status,
        placed_at: order.placedAt,
        total: order.total,
        currency: order.currency,
        tracking_number: order.trackingNumber ?? null,
        cancelled_at: order.cancelledAt ?? null,
        can_cancel: order.status === 'processing',
        items: order.items.map((i) => ({ product_id: i.productId, name: store.findProduct(i.productId)?.name ?? i.productId, quantity: i.quantity })),
      });
    },
  );

  server.registerTool(
    'cancel_order',
    {
      title: 'Cancel order',
      description:
        'Cancel an order that is still processing. This is a two-step action. Step 1: call with order_id and email only. It changes nothing and returns a summary plus a confirmation_token. Step 2: show the summary to the customer and ask them to confirm. Only after they explicitly say yes, call again with the same order_id and email plus the confirmation_token. Never reuse or invent a token, and never run step 2 without the customer\'s explicit confirmation in this conversation.',
      inputSchema: {
        order_id: orderId,
        email,
        confirmation_token: z
          .string()
          .trim()
          .max(200)
          .optional()
          .describe('Token returned by step 1. Omit on the first call.'),
      },
      annotations: { title: 'Cancel order', readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ order_id, email, confirmation_token }) => {
      const order = store.findOrder(order_id, email);
      if (!order) return fail('No order matches that order id and email.');
      if (order.status === 'cancelled') return json({ status: 'already_cancelled', order_id: order.id, cancelled_at: order.cancelledAt });
      if (order.status !== 'processing') {
        return fail(`Order ${order.id} is ${order.status} and can no longer be cancelled. Offer a return instead.`);
      }
      const secret = ctx.confirmSecret;
      if (!secret || secret.length < 32) return fail('Server is not configured for cancellations (CONFIRM_SECRET missing or too short).');

      if (!confirmation_token) {
        const { token, expiresAt } = await issueConfirmationToken(secret, order.id, email);
        return json({
          status: 'confirmation_required',
          message: 'Nothing has been cancelled yet. Ask the customer to confirm, then call cancel_order again with this confirmation_token.',
          order: { order_id: order.id, total: order.total, currency: order.currency, refund_amount: order.total, items: order.items.map((i) => ({ name: store.findProduct(i.productId)?.name ?? i.productId, quantity: i.quantity })) },
          confirmation_token: token,
          expires_in_seconds: Math.round(CONFIRM_TTL_MS / 1000),
          expires_at: new Date(expiresAt).toISOString(),
        });
      }

      const check = await verifyConfirmationToken(secret, confirmation_token, order.id, email);
      if (!check.ok) {
        const hint = check.reason === 'expired' ? 'It has expired. Start again without a token.' : 'Start again without a token.';
        return fail(`Confirmation token is ${check.reason}. ${hint}`);
      }
      store.cancel(order);
      return json({
        status: 'cancelled',
        order_id: order.id,
        cancelled_at: order.cancelledAt,
        refund_amount: order.total,
        currency: order.currency,
        message: 'The order was cancelled and the refund is on its way.',
      });
    },
  );

  return server;
}
