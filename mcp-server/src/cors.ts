// CORS and Origin checks for a browser on another origin (the storefront on Pages or Vercel).
// McpToolSource sends no credentials, so `*` is answered with `*`. A request whose Origin is not allowed gets 403,
// as the MCP specification asks. Requests with no Origin header (curl, server-to-server) pass.

const MAX_AGE = '600';

export function parseAllowed(value: string | undefined): string[] {
  return (value ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}

export function originAllowed(origin: string, allowed: string[]): boolean {
  return allowed.includes('*') || allowed.includes(origin);
}

export function corsHeaders(request: Request, allowed: string[]): Record<string, string> {
  const origin = request.headers.get('origin');
  if (!origin || !originAllowed(origin, allowed)) return {};
  const any = allowed.includes('*');
  const requested = request.headers.get('access-control-request-headers');
  return {
    'Access-Control-Allow-Origin': any ? '*' : origin,
    ...(any ? {} : { Vary: 'Origin' }),
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    // Echo the headers the client names. The MCP client adds mcp-method and mcp-name in newer revisions.
    ...(requested ? { 'Access-Control-Allow-Headers': requested } : {}),
    'Access-Control-Max-Age': MAX_AGE,
    'Access-Control-Expose-Headers': 'mcp-session-id',
  };
}

export function withHeaders(response: Response, headers: Record<string, string>): Response {
  const out = new Response(response.body, response);
  for (const [k, v] of Object.entries(headers)) out.headers.set(k, v);
  return out;
}
