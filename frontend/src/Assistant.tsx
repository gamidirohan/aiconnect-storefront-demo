import { AiChatPopup } from '@tensorpass/aiconnect-react';
import type { ApprovalSetting, ToolCall } from '@tensorpass/aiconnect';
import { MCP_URL } from './config.ts';

const SYSTEM = `You are the shopping assistant for Northwind Goods, a small online store.
- Always call search_products before recommending anything. Never invent products, prices or stock.
- Use check_availability before saying an item can ship.
- To look up or cancel an order you need the order id and the email on the order. Ask for both if missing.
- cancel_order has two steps. First call it without a confirmation_token and show the customer the order summary and refund amount. Ask "Do you want me to cancel this order?" and wait. Only after the customer clearly says yes, call it again with the confirmation_token from step 1.
- Be brief and friendly.`;

// Tools shown with readable names on approval cards.
const TOOL_LABELS = {
  search_products: 'Search products',
  check_availability: 'Check availability',
  get_order_status: 'Look up order',
  cancel_order: 'Cancel order',
};

// Read tools carry readOnlyHint and run with no card. cancel_order is the only write:
// - step 1 (no confirmation_token) changes nothing, so it runs with no card;
// - step 2 (with a token) is the mutation, so the visitor must click Approve first.
// The server enforces the token on its own, so a page that skipped this policy still could not cancel in one call.
const APPROVAL: ApprovalSetting = {
  mode: 'ask',
  rules: [
    { tool: 'cancel_order', when: (args) => !args.confirmation_token, effect: 'allow' },
    { tool: 'cancel_order', effect: 'ask' },
  ],
};

function cancelDetails(call: ToolCall) {
  if (call.name !== 'cancel_order') return undefined;
  const args = call.arguments as { order_id?: unknown; email?: unknown };
  return (
    <p>
      Cancel order <strong>{String(args.order_id ?? '')}</strong> for {String(args.email ?? '')}. This cannot be undone.
    </p>
  );
}

export function Assistant() {
  return (
    <AiChatPopup
      title="Northwind assistant"
      intro="Ask about products, stock or your orders."
      system={SYSTEM}
      mcp={MCP_URL}
      toolLabels={TOOL_LABELS}
      approval={APPROVAL}
      approvalDetails={cancelDetails}
      launcherLabel="Ask the assistant"
      suggestions={[
        'Wireless headphones under $150',
        'Is the Orbit Smart Watch in stock?',
        'Where is order ORD-1002? My email is alex@example.com',
        'Cancel order ORD-1001 (alex@example.com)',
      ]}
    />
  );
}
