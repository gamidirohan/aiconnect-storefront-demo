import { useMemo, useState } from 'react';
import { Assistant } from './Assistant.tsx';
import { CATEGORIES, PRODUCTS } from './products.ts';
import type { Category, Product } from './products.ts';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

function ProductCard({ product, onAdd }: { product: Product; onAdd: (p: Product) => void }) {
  return (
    <article className="card" data-category={product.category}>
      <div className="card-media" aria-hidden="true">
        <span>{product.name.slice(0, 1)}</span>
      </div>
      <div className="card-body">
        <p className="card-meta">
          <span className="tag">{product.category}</span>
          <span className="sku">{product.id}</span>
        </p>
        <h3>{product.name}</h3>
        <p className="card-desc">{product.description}</p>
        <div className="card-foot">
          <div>
            <strong className="price">{money.format(product.price)}</strong>
            <span className={product.inStock ? 'stock in' : 'stock out'}>{product.inStock ? 'In stock' : 'Sold out'}</span>
          </div>
          <button className="btn" disabled={!product.inStock} onClick={() => onAdd(product)}>
            Add to cart
          </button>
        </div>
      </div>
    </article>
  );
}

export function App() {
  const [category, setCategory] = useState<Category | 'all'>('all');
  const [cart, setCart] = useState(0);
  const visible = useMemo(() => PRODUCTS.filter((p) => category === 'all' || p.category === category), [category]);

  return (
    <>
      <header className="site-header">
        <div className="container bar">
          <a className="brand" href="/">
            <span className="brand-mark" aria-hidden="true">N</span>
            Northwind Goods
          </a>
          <nav aria-label="Primary">
            <a href="#shop">Shop</a>
            <a href="#help">Help</a>
          </nav>
          <button className="btn btn-ghost" aria-label={`Cart, ${cart} items`}>
            Cart <span className="badge">{cart}</span>
          </button>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="container">
            <p className="eyebrow">Demo storefront</p>
            <h1>Everyday tech, with an assistant that checks the shelves.</h1>
            <p className="lede">
              Ask the chat in the corner to find a product, check stock, track an order or cancel one. It runs on your own AI
              account through TensorPass AI Connect.
            </p>
            <a className="btn btn-lg" href="#shop">Browse products</a>
          </div>
        </section>

        <section id="shop" className="container section">
          <div className="section-head">
            <h2>Shop</h2>
            <div className="chips" role="tablist" aria-label="Categories">
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  role="tab"
                  aria-selected={category === c.id}
                  className={category === c.id ? 'chip active' : 'chip'}
                  onClick={() => setCategory(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid">
            {visible.map((p) => (
              <ProductCard key={p.id} product={p} onAdd={() => setCart((n) => n + 1)} />
            ))}
          </div>
        </section>

        <section id="help" className="container section help">
          <h2>Try the assistant</h2>
          <p>
            Sample customers: <code>alex@example.com</code> (ORD-1001 processing, ORD-1002 shipped),{' '}
            <code>sam@example.com</code> (ORD-1003 delivered, ORD-1004 processing). Cancelling shows a summary first and needs
            your approval before anything changes.
          </p>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container">Demo data only. Nothing here is for sale.</div>
      </footer>

      <Assistant />
    </>
  );
}
