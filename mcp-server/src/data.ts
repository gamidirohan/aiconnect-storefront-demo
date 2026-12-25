// In-memory mock data. State lives in the Worker isolate, so it resets on cold start and is not shared between
// isolates. Swap these functions for a database (D1, KV, Durable Object) in a real deployment.

export type Product = {
  id: string;
  name: string;
  category: 'audio' | 'wearables' | 'home' | 'accessories';
  price: number;
  currency: 'USD';
  description: string;
  stock: number;
};

export type OrderStatus = 'processing' | 'shipped' | 'delivered' | 'cancelled';

export type Order = {
  id: string;
  email: string;
  status: OrderStatus;
  placedAt: string;
  items: { productId: string; quantity: number }[];
  total: number;
  currency: 'USD';
  trackingNumber?: string;
  cancelledAt?: string;
};

const seedProducts = (): Product[] => [
  { id: 'p-100', name: 'Aurora Wireless Headphones', category: 'audio', price: 149, currency: 'USD', description: 'Over-ear, noise cancelling, 40 hour battery.', stock: 25 },
  { id: 'p-101', name: 'Pebble Bluetooth Speaker', category: 'audio', price: 59, currency: 'USD', description: 'Pocket-size waterproof speaker with 12 hour battery.', stock: 60 },
  { id: 'p-102', name: 'Tempo Fitness Band', category: 'wearables', price: 79, currency: 'USD', description: 'Heart rate, sleep tracking and 14 day battery.', stock: 0 },
  { id: 'p-103', name: 'Orbit Smart Watch', category: 'wearables', price: 229, currency: 'USD', description: 'AMOLED display, GPS and contactless payments.', stock: 8 },
  { id: 'p-104', name: 'Lumen Desk Lamp', category: 'home', price: 45, currency: 'USD', description: 'Dimmable LED lamp with a wireless charging base.', stock: 40 },
  { id: 'p-105', name: 'Haven Air Purifier', category: 'home', price: 129, currency: 'USD', description: 'HEPA filter for rooms up to 30 square meters.', stock: 3 },
  { id: 'p-106', name: 'Slate Laptop Sleeve 14"', category: 'accessories', price: 35, currency: 'USD', description: 'Water-resistant recycled felt sleeve.', stock: 120 },
  { id: 'p-107', name: 'Volt 65W USB-C Charger', category: 'accessories', price: 39, currency: 'USD', description: 'Compact GaN charger with two USB-C ports.', stock: 75 },
  { id: 'p-108', name: 'Drift Wireless Earbuds', category: 'audio', price: 99, currency: 'USD', description: 'In-ear buds with transparency mode and a charging case.', stock: 0 },
  { id: 'p-109', name: 'Canvas Everyday Backpack', category: 'accessories', price: 85, currency: 'USD', description: '22 liter backpack with a padded laptop pocket.', stock: 18 },
];

const seedOrders = (): Order[] => [
  { id: 'ORD-1001', email: 'alex@example.com', status: 'processing', placedAt: '2026-01-12T09:30:00Z', items: [{ productId: 'p-100', quantity: 1 }, { productId: 'p-107', quantity: 1 }], total: 188, currency: 'USD' },
  { id: 'ORD-1002', email: 'alex@example.com', status: 'shipped', placedAt: '2026-01-08T14:05:00Z', items: [{ productId: 'p-103', quantity: 1 }], total: 229, currency: 'USD', trackingNumber: 'TP-778120-US' },
  { id: 'ORD-1003', email: 'sam@example.com', status: 'delivered', placedAt: '2025-12-28T18:45:00Z', items: [{ productId: 'p-104', quantity: 2 }], total: 90, currency: 'USD', trackingNumber: 'TP-551904-US' },
  { id: 'ORD-1004', email: 'sam@example.com', status: 'processing', placedAt: '2026-01-13T08:10:00Z', items: [{ productId: 'p-109', quantity: 1 }, { productId: 'p-106', quantity: 1 }], total: 120, currency: 'USD' },
  { id: 'ORD-1005', email: 'jo@example.com', status: 'cancelled', placedAt: '2026-01-02T11:00:00Z', items: [{ productId: 'p-105', quantity: 1 }], total: 129, currency: 'USD', cancelledAt: '2026-01-02T13:20:00Z' },
];

export class Store {
  products: Product[];
  orders: Order[];

  constructor() {
    this.products = seedProducts();
    this.orders = seedOrders();
  }

  searchProducts(opts: { query?: string; category?: string; maxPrice?: number; inStockOnly?: boolean; limit: number }) {
    const terms = (opts.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    return this.products
      .filter((p) => !opts.category || p.category === opts.category)
      .filter((p) => opts.maxPrice === undefined || p.price <= opts.maxPrice)
      .filter((p) => !opts.inStockOnly || p.stock > 0)
      .filter((p) => {
        const haystack = `${p.name} ${p.description} ${p.category}`.toLowerCase();
        return terms.every((t) => haystack.includes(t));
      })
      .slice(0, opts.limit);
  }

  findProduct(id: string) {
    return this.products.find((p) => p.id.toLowerCase() === id.toLowerCase());
  }

  // Orders are looked up by id and the email on the order, so one customer cannot read another's order.
  findOrder(id: string, email: string) {
    const order = this.orders.find((o) => o.id.toLowerCase() === id.toLowerCase());
    if (!order || order.email.toLowerCase() !== email.toLowerCase()) return undefined;
    return order;
  }

  // Marks the order cancelled and returns its items to stock. Callers check the status first.
  cancel(order: Order, now = new Date()) {
    order.status = 'cancelled';
    order.cancelledAt = now.toISOString();
    for (const item of order.items) {
      const product = this.findProduct(item.productId);
      if (product) product.stock += item.quantity;
    }
  }
}

// Module-level store: one per isolate.
export const store = new Store();
