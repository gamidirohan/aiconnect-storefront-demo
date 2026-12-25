// Display copy of the catalog. The MCP server holds the authoritative data (mcp-server/src/data.ts);
// keep ids and prices in sync when you edit either.

export type Category = 'audio' | 'wearables' | 'home' | 'accessories';

export type Product = {
  id: string;
  name: string;
  category: Category;
  price: number;
  description: string;
  inStock: boolean;
};

export const CATEGORIES: { id: Category | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'audio', label: 'Audio' },
  { id: 'wearables', label: 'Wearables' },
  { id: 'home', label: 'Home' },
  { id: 'accessories', label: 'Accessories' },
];

export const PRODUCTS: Product[] = [
  { id: 'p-100', name: 'Aurora Wireless Headphones', category: 'audio', price: 149, description: 'Over-ear, noise cancelling, 40 hour battery.', inStock: true },
  { id: 'p-101', name: 'Pebble Bluetooth Speaker', category: 'audio', price: 59, description: 'Pocket-size waterproof speaker with 12 hour battery.', inStock: true },
  { id: 'p-102', name: 'Tempo Fitness Band', category: 'wearables', price: 79, description: 'Heart rate, sleep tracking and 14 day battery.', inStock: false },
  { id: 'p-103', name: 'Orbit Smart Watch', category: 'wearables', price: 229, description: 'AMOLED display, GPS and contactless payments.', inStock: true },
  { id: 'p-104', name: 'Lumen Desk Lamp', category: 'home', price: 45, description: 'Dimmable LED lamp with a wireless charging base.', inStock: true },
  { id: 'p-105', name: 'Haven Air Purifier', category: 'home', price: 129, description: 'HEPA filter for rooms up to 30 square meters.', inStock: true },
  { id: 'p-106', name: 'Slate Laptop Sleeve 14"', category: 'accessories', price: 35, description: 'Water-resistant recycled felt sleeve.', inStock: true },
  { id: 'p-107', name: 'Volt 65W USB-C Charger', category: 'accessories', price: 39, description: 'Compact GaN charger with two USB-C ports.', inStock: true },
  { id: 'p-108', name: 'Drift Wireless Earbuds', category: 'audio', price: 99, description: 'In-ear buds with transparency mode and a charging case.', inStock: false },
  { id: 'p-109', name: 'Canvas Everyday Backpack', category: 'accessories', price: 85, description: '22 liter backpack with a padded laptop pocket.', inStock: true },
];
