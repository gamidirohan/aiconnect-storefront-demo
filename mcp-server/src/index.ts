import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { corsHeaders, originAllowed, parseAllowed, withHeaders } from './cors.js';
import { store } from './data.js';
import { createServer } from './tools.js';

export interface Env {
  /** Comma-separated browser origins allowed to call /mcp, or "*". */
  ALLOWED_ORIGINS?: string;
  /** HMAC key (32+ chars) for cancel_order confirmation tokens. Set as a secret. */
  CONFIRM_SECRET?: string;
}

const text = (body: string, status: number, headers: Record<string, string> = {}) =>
  new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', ...headers } });

export async function handle(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);

  if (pathname === '/' || pathname === '/health') {
    return Response.json({ name: 'tensorpass-demo-store', mcp: '/mcp', tools: ['search_products', 'check_availability', 'get_order_status', 'cancel_order'] });
  }
  if (pathname !== '/mcp') return text('Not found', 404);

  const allowed = parseAllowed(env.ALLOWED_ORIGINS);
  const origin = request.headers.get('origin');
  if (origin && !originAllowed(origin, allowed)) return text('Origin not allowed', 403);
  const cors = corsHeaders(request, allowed);

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  // Stateless server: no sessions and no server-initiated SSE stream, so only POST is served.
  if (request.method !== 'POST') return text('Method not allowed', 405, { Allow: 'POST, OPTIONS', ...cors });

  // One server and transport per request keeps the Worker stateless. JSON responses avoid holding an SSE stream open.
  const server = createServer({ store, confirmSecret: env.CONFIRM_SECRET });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  const response = await transport.handleRequest(request);
  return withHeaders(response, cors);
}

export default { fetch: handle } satisfies ExportedHandler<Env>;
