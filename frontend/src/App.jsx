import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown, ArrowRight, Check, ChevronDown, Heart, Leaf, LockKeyhole,
  Menu, PackageCheck, Pencil, Plus, Search, ShoppingBag, Sparkles, Star, Trash2, X,
} from "lucide-react";

const TOKEN_KEY = "northstar_token";
const CART_KEY = "northstar_cart";
const money = (value) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);

export default function App() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(["All"]);
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [cart, setCart] = useState(() => JSON.parse(localStorage.getItem(CART_KEY) || "[]"));
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || "");
  const [view, setView] = useState("shop");
  const [overlay, setOverlay] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const request = useCallback(async (path, options = {}) => {
    const response = await fetch(`/api${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Something went wrong. Please try again.");
    return data;
  }, [token]);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: "12" });
      if (query.trim()) params.set("q", query.trim());
      if (category !== "All") params.set("category", category);
      const data = await request(`/products?${params}`);
      setProducts(data.products);
      setPages(Math.max(data.pages, 1));
      setCategories(["All", ...data.categories]);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [category, page, query, request]);

  useEffect(() => { loadProducts(); }, [loadProducts]);

  useEffect(() => {
    if (!token) {
      setUser(null);
      return;
    }
    request("/auth/me")
      .then((data) => setUser(data.user))
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        setToken("");
        setUser(null);
      });
  }, [request, token]);

  useEffect(() => { localStorage.setItem(CART_KEY, JSON.stringify(cart)); }, [cart]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 2800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart]);
  const subtotal = useMemo(() => cart.reduce((sum, item) => sum + item.price * item.qty, 0), [cart]);
  const shipping = subtotal >= 75 || subtotal === 0 ? 0 : 6;

  function addToCart(product) {
    setCart((current) => {
      const found = current.find((item) => item._id === product._id);
      if (found) return current.map((item) => item._id === product._id ? { ...item, qty: item.qty + 1 } : item);
      return [...current, { _id: product._id, name: product.name, image: product.image, price: product.price, qty: 1 }];
    });
    setNotice("Added to your bag");
  }

  function changeQuantity(id, amount) {
    setCart((current) => current
      .map((item) => item._id === id ? { ...item, qty: item.qty + amount } : item)
      .filter((item) => item.qty > 0));
  }

  function signOut() {
    localStorage.removeItem(TOKEN_KEY);
    setToken("");
    setUser(null);
    setView("shop");
    setNotice("You have been signed out");
  }

  function authenticated(result) {
    localStorage.setItem(TOKEN_KEY, result.token);
    setToken(result.token);
    setUser(result.user);
    setOverlay("");
    setNotice(`Welcome, ${result.user.name.split(" ")[0]}`);
  }

  async function placeOrder(form) {
    const order = await request("/orders", {
      method: "POST",
      body: JSON.stringify({ items: cart.map((item) => ({ product: item._id, qty: item.qty })), shippingAddress: form }),
    });
    setCart([]);
    setOverlay("");
    setView("orders");
    setNotice(`Order placed · ${order._id.slice(-7).toUpperCase()}`);
  }

  return (
    <div className="app-shell">
      <div className="announcement"><Sparkles size={13} /> A little more thoughtful. A lot more you. <span>Complimentary shipping over $75</span></div>
      <header className="site-header">
        <button className="mobile-menu icon-button" aria-label={mobileMenuOpen ? "Close menu" : "Open menu"} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>{mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}</button>
        <button className="brand" onClick={() => { setView("shop"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
          <span className="brand-mark">n.</span><span>northstar<span className="brand-dot">.</span></span>
        </button>
        <nav className={mobileMenuOpen ? "main-nav mobile-open" : "main-nav"} aria-label="Main navigation">
          <button className={view === "shop" ? "active" : ""} onClick={() => { setView("shop"); setMobileMenuOpen(false); }}>Shop all</button>
          <button onClick={() => { setCategory("Home"); setPage(1); setView("shop"); setMobileMenuOpen(false); }}>Home goods</button>
          <button onClick={() => { setCategory("Accessories"); setPage(1); setView("shop"); setMobileMenuOpen(false); }}>Accessories</button>
          {user && <button className={view === "orders" ? "active" : ""} onClick={() => { setView("orders"); setMobileMenuOpen(false); }}>My orders</button>}
          {user?.role === "admin" && <button className={view === "admin" ? "active" : ""} onClick={() => { setView("admin"); setMobileMenuOpen(false); }}>Manage</button>}
        </nav>
        <div className="header-actions">
          <button className="icon-button search-trigger" aria-label="Search products" onClick={() => document.getElementById("catalog-search")?.focus()}><Search size={19} /></button>
          {user ? (
            <button className="account-button" onClick={signOut}><span className="avatar">{user.name[0]}</span><span className="account-name">{user.name.split(" ")[0]}</span><ChevronDown size={14} /></button>
          ) : <button className="login-link" onClick={() => setOverlay("auth")}>Sign in</button>}
          <button className="bag-button" onClick={() => setOverlay("cart")} aria-label={`Shopping bag, ${cartCount} items`}>
            <ShoppingBag size={19} /><span className="bag-label">Bag</span><span className="bag-count">{cartCount}</span>
          </button>
        </div>
      </header>

      {view === "shop" && <main>
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-line" /> THE EVERYDAY EDIT</p>
            <h1>Good things,<br /><em>thoughtfully</em> found.</h1>
            <p className="hero-description">Considered pieces for the spaces you make, the people you love, and all the in-between.</p>
            <button className="button button-dark hero-cta" onClick={() => document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" })}>Explore the collection <ArrowDown size={16} /></button>
            <div className="hero-note"><span className="note-star">✳</span> A small shop for a more considered life.</div>
          </div>
          <div className="hero-image">
            <img src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1500&q=88" alt="Sunlit, thoughtfully styled living room" />
            <div className="image-caption"><span>01 / 04</span><span>The softer side of home</span><ArrowRight size={15} /></div>
            <div className="hero-sticker"><span>MADE FOR</span><strong>the<br />everyday</strong><span>✳ &nbsp;WITH CARE</span></div>
          </div>
          <div className="hero-side-label">OBJECTS WITH A LITTLE MORE MEANING · EST. 2024</div>
        </section>

        <section className="benefits" aria-label="Shopping benefits">
          <div><Leaf size={17} /><span>Thoughtful materials</span></div><i />
          <div><PackageCheck size={17} /><span>Packed with care</span></div><i />
          <div><Heart size={17} /><span>Small makers, big heart</span></div><i />
          <div><LockKeyhole size={16} /><span>Secure checkout</span></div>
        </section>

        <section id="collection" className="collection">
          <div className="section-heading">
            <div><p className="eyebrow"><span className="eyebrow-line" /> YOUR NEXT FAVORITE THING</p><h2>Find your <em>everyday.</em></h2></div>
            <p className="section-intro">Useful, beautiful, and just a little unexpected.<br />Things worth keeping around.</p>
          </div>
          <div className="catalog-tools">
            <div className="category-list">
              {categories.map((item) => <button key={item} className={category === item ? "category-pill selected" : "category-pill"} onClick={() => { setCategory(item); setPage(1); }}>{item}</button>)}
            </div>
            <label className="search-box"><Search size={17} /><input id="catalog-search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Find something lovely..." /><span>⌘ K</span></label>
          </div>
          {error && <div className="status-message error-message">{error} <button onClick={loadProducts}>Try again</button></div>}
          {loading && <div className="status-message">Finding the good stuff...</div>}
          {!loading && !error && products.length === 0 && <div className="empty-state"><span>✳</span><h3>No finds just yet</h3><p>Try another search or category.</p></div>}
          <div className="product-grid">
            {products.map((product, index) => <article className="product-card" key={product._id}>
              <div className={`product-image product-tone-${index % 4}`}>
                <img src={product.image} alt={product.name} loading="lazy" />
                {product.featured && <span className="product-tag">SHOP FAVORITE</span>}
                <button className="favorite-button" aria-label={`Save ${product.name}`} onClick={() => setNotice("Sign in to save your favorites")}><Heart size={17} /></button>
                <button className="quick-add" onClick={() => addToCart(product)}><Plus size={16} /> Quick add</button>
              </div>
              <div className="product-info">
                <div><p className="product-category">{product.category}</p><h3>{product.name}</h3></div>
                <strong>{money(product.price)}</strong>
              </div>
              <div className="product-meta"><span className="rating"><Star size={13} fill="currentColor" /> {Number(product.rating || 0).toFixed(1)} <span>({product.numReviews || 0})</span></span><span>{product.countInStock > 0 ? "In stock" : "Sold out"}</span></div>
            </article>)}
          </div>
          {pages > 1 && <div className="pagination"><button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {pages}</span><button disabled={page === pages} onClick={() => setPage(page + 1)}>Next <ArrowRight size={14} /></button></div>}
          <div className="collection-footer"><span>MADE TO BE LIVED WITH</span><span>01 — 06</span></div>
        </section>

        <section className="story-band">
          <div className="story-image"><img src="https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?auto=format&fit=crop&w=1200&q=85" alt="Natural textures and warm light in a home" /></div>
          <div className="story-copy"><p className="eyebrow"><span className="eyebrow-line" /> A NOTE FROM US</p><h2>Less, but<br /><em>more meaningful.</em></h2><p>We believe the things you live with should feel like you. So we look for useful objects, good materials, and the kind of details that make an ordinary Tuesday feel a little special.</p><button className="text-link" onClick={() => setNotice("Our story is still being written.")}>A little about us <ArrowRight size={16} /></button><span className="story-scribble">keep the<br />good stuff <span>↗</span></span></div>
        </section>
      </main>}

      {view === "orders" && <OrdersView request={request} onSignIn={() => setOverlay("auth")} />}
      {view === "admin" && user?.role === "admin" && <AdminView request={request} onChanged={loadProducts} />}

      <footer className="site-footer">
        <div className="footer-top"><div><a className="brand footer-brand" href="#top"><span className="brand-mark">n.</span><span>northstar<span className="brand-dot">.</span></span></a><p>Good things for the everyday.<br />Found with care, kept for a while.</p></div><div className="footer-links"><div><b>Explore</b><button onClick={() => { setView("shop"); setCategory("All"); }}>Shop all</button><button onClick={() => { setView("shop"); setCategory("Home"); }}>Home goods</button><button onClick={() => { setView("shop"); setCategory("Accessories"); }}>Accessories</button></div><div><b>Need a hand?</b><a href="mailto:hello@northstar.store">Get in touch</a><button onClick={() => setNotice("Shipping is complimentary on orders over $75.")}>Shipping info</button><button onClick={() => setOverlay("auth")}>Your account</button></div></div></div>
        <div className="footer-bottom"><span>© 2026 NORTHSTAR GOODS. MADE FOR THE EVERYDAY.</span><span>THOUGHTFULLY FOUND · ALWAYS</span><span>INSTAGRAM &nbsp; ↗</span></div>
      </footer>

      {overlay === "cart" && <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setOverlay(""); }}><aside className="drawer">
        <div className="drawer-head"><div><p className="eyebrow">YOUR LITTLE COLLECTION</p><h2>Your bag <span>({cartCount})</span></h2></div><button className="icon-button" onClick={() => setOverlay("")} aria-label="Close bag"><X /></button></div>
        {cart.length === 0 ? <div className="cart-empty"><span className="empty-bag"><ShoppingBag size={25} /></span><h3>Room for something good.</h3><p>Your bag is taking a little breather.</p><button className="button button-dark" onClick={() => { setOverlay(""); setView("shop"); }}>Explore the collection <ArrowRight size={16} /></button></div> : <>
          <div className="cart-items">{cart.map((item) => <div className="cart-item" key={item._id}><img src={item.image} alt="" /><div className="cart-item-copy"><p>{item.name}</p><span>{money(item.price)}</span><div className="quantity"><button onClick={() => changeQuantity(item._id, -1)} aria-label="Decrease quantity">−</button><span>{item.qty}</span><button onClick={() => changeQuantity(item._id, 1)} aria-label="Increase quantity">+</button></div></div><button className="remove-item" onClick={() => changeQuantity(item._id, -item.qty)} aria-label={`Remove ${item.name}`}><Trash2 size={16} /></button></div>)}</div>
          <div className="cart-summary"><div className="shipping-meter"><span>{subtotal >= 75 ? "You've unlocked complimentary shipping!" : `You're ${money(75 - subtotal)} away from complimentary shipping`}</span><div><i style={{ width: `${Math.min(subtotal / 75 * 100, 100)}%` }} /></div></div><div className="summary-row"><span>Subtotal</span><strong>{money(subtotal)}</strong></div><div className="summary-row"><span>Shipping</span><strong>{shipping === 0 ? "Complimentary" : money(shipping)}</strong></div><div className="summary-row summary-total"><span>Total</span><strong>{money(subtotal + shipping)}</strong></div><button className="button button-dark checkout-button" onClick={() => { if (!user) setOverlay("auth"); else setOverlay("checkout"); }}>Continue to checkout <ArrowRight size={16} /></button><p className="cart-safe"><LockKeyhole size={13} /> Secure checkout · Cash on delivery</p></div>
        </>}
      </aside></div>}
      {overlay === "auth" && <AuthModal onClose={() => setOverlay("")} onSuccess={authenticated} />}
      {overlay === "checkout" && <CheckoutModal onClose={() => setOverlay("")} onSubmit={placeOrder} />}
      {notice && <div className="toast"><span><Check size={15} /></span>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={15} /></button></div>}
    </div>
  );
}

function AuthModal({ onClose, onSuccess }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/auth/${mode === "login" ? "login" : "register"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to sign in.");
      onSuccess(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="overlay centered" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="auth-card">
    <button className="modal-close icon-button" onClick={onClose} aria-label="Close"><X /></button><span className="auth-mark">n.</span><p className="eyebrow">COME ON IN</p><h2>{mode === "login" ? "Good to see you." : "Make yourself at home."}</h2><p className="auth-intro">{mode === "login" ? "Sign in to see your orders and pick up where you left off." : "Create an account to keep your favorite finds close."}</p>
    <form onSubmit={submit} className="form-stack">
      {mode === "register" && <label>Your name<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} autoComplete="name" /></label>}
      <label>Email address<input required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} autoComplete="email" /></label>
      <label>Password<input required type="password" minLength={8} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} autoComplete={mode === "login" ? "current-password" : "new-password"} /></label>
      {error && <p className="form-error">{error}</p>}
      <button className="button button-dark form-submit" disabled={busy}>{busy ? "One moment..." : mode === "login" ? "Sign in" : "Create account"} <ArrowRight size={16} /></button>
    </form>
    <p className="auth-switch">{mode === "login" ? "New around here?" : "Already have an account?"} <button onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>{mode === "login" ? "Create an account" : "Sign in"}</button></p>
  </section></div>;
}

function CheckoutModal({ onClose, onSubmit }) {
  const [form, setForm] = useState({ fullName: "", line1: "", city: "", postalCode: "", country: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try { await onSubmit(form); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <div className="overlay centered"><section className="auth-card checkout-card">
    <button className="modal-close icon-button" onClick={onClose} aria-label="Close"><X /></button><p className="eyebrow">ALMOST YOURS</p><h2>Where should it go?</h2><p className="auth-intro">Your order ships with care. Payment is collected on delivery.</p>
    <form onSubmit={submit} className="form-stack">
      {[["fullName", "Full name"], ["line1", "Street address"], ["city", "City"], ["postalCode", "Postal code"], ["country", "Country"]].map(([key, label]) => <label key={key}>{label}<input required value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>)}
      {error && <p className="form-error">{error}</p>}
      <button className="button button-dark form-submit" disabled={busy}>{busy ? "Placing your order..." : "Place order · Cash on delivery"} <ArrowRight size={16} /></button>
    </form>
  </section></div>;
}

function OrdersView({ request, onSignIn }) {
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    request("/orders/mine").then(setOrders).catch((err) => setError(err.message));
  }, [request]);
  return <main className="account-page"><p className="eyebrow"><span className="eyebrow-line" /> YOUR NORTHSTAR ACCOUNT</p><h1>Your <em>orders.</em></h1><p className="account-lead">A little record of the good things headed your way.</p>
    {error ? <div className="status-message error-message">{error}<button onClick={onSignIn}>Sign in</button></div> : orders.length === 0 ? <div className="empty-state"><span>✳</span><h3>Nothing on its way (yet).</h3><p>When you place an order, you'll find it here.</p><a className="button button-dark" href="/">Find something good <ArrowRight size={15} /></a></div> : <div className="orders-list">{orders.map((order) => <article key={order._id} className="order-card"><div className="order-card-head"><div><span>ORDER {order._id.slice(-7).toUpperCase()}</span><p>{new Date(order.createdAt).toLocaleDateString()}</p></div><span className={order.isDelivered ? "order-status delivered" : "order-status"}>{order.isDelivered ? "Delivered" : "On its way"}</span></div><div className="order-products">{order.items.map((item) => <div key={item.product}><img src={item.image} alt="" /><span>{item.name} <i>× {item.qty}</i></span><strong>{money(item.price * item.qty)}</strong></div>)}</div><div className="order-total"><span>Cash on delivery</span><strong>Total {money(order.totalPrice)}</strong></div></article>)}</div>}
  </main>;
}

function AdminView({ request, onChanged }) {
  const emptyProduct = { name: "", description: "", image: "", category: "", price: "", countInStock: "", featured: false };
  const [form, setForm] = useState(emptyProduct);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [catalog, allOrders] = await Promise.all([request("/products?limit=24"), request("/orders")]);
      setProducts(catalog.products);
      setOrders(allOrders);
      setError("");
    } catch (err) { setError(err.message); }
  }, [request]);
  useEffect(() => { refresh(); }, [refresh]);

  async function saveProduct(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(editingId ? `/products/${editingId}` : "/products", {
        method: editingId ? "PUT" : "POST",
        body: JSON.stringify({ ...form, price: Number(form.price), countInStock: Number(form.countInStock) }),
      });
      setForm(emptyProduct);
      setEditingId("");
      setNotice(editingId ? "Product details saved." : "Product added to the collection.");
      await refresh();
      onChanged();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  function editProduct(product) {
    setForm({
      name: product.name,
      description: product.description,
      image: product.image,
      category: product.category,
      price: String(product.price),
      countInStock: String(product.countInStock),
      featured: Boolean(product.featured),
    });
    setEditingId(product._id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function removeProduct(id) {
    try {
      await request(`/products/${id}`, { method: "DELETE" });
      if (editingId === id) {
        setEditingId("");
        setForm(emptyProduct);
      }
      setNotice("Product removed.");
      await refresh();
      onChanged();
    } catch (err) { setError(err.message); }
  }

  async function markDelivered(id) {
    try {
      await request(`/orders/${id}/deliver`, { method: "PATCH" });
      setNotice("Order marked as delivered.");
      await refresh();
    } catch (err) { setError(err.message); }
  }

  return <main className="account-page admin-page"><p className="eyebrow"><span className="eyebrow-line" /> STORE WORKROOM</p><h1>Good morning, <em>maker.</em></h1><p className="account-lead">A quick look at the things and orders you're caring for.</p>
    {error && <p className="form-error admin-feedback">{error}</p>}{notice && <p className="success-message admin-feedback"><Check size={15} />{notice}</p>}
    <div className="admin-stats"><div><span>PRODUCTS</span><strong>{products.length}</strong></div><div><span>ORDERS</span><strong>{orders.length}</strong></div><div><span>TO DELIVER</span><strong>{orders.filter((order) => !order.isDelivered).length}</strong></div></div>
    <div className="admin-layout"><section className="admin-panel"><div className="panel-title"><div><p className="eyebrow">{editingId ? "REFINE THE COLLECTION" : "GROW THE COLLECTION"}</p><h2>{editingId ? "Edit product" : "Add a product"}</h2></div>{editingId ? <Pencil size={18} /> : <Plus size={20} />}</div><form className="form-stack admin-form" onSubmit={saveProduct}>
      <label>Product name<input required maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <label>Description<textarea required maxLength={2000} rows="3" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
      <label>Image URL<input required type="url" value={form.image} onChange={(event) => setForm({ ...form, image: event.target.value })} /></label>
      <div className="form-row"><label>Category<input required value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /></label><label>Price ($)<input required type="number" min="0" step="0.01" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} /></label></div>
      <label>Units in stock<input required type="number" min="0" step="1" value={form.countInStock} onChange={(event) => setForm({ ...form, countInStock: event.target.value })} /></label>
      <label className="checkbox-label"><input type="checkbox" checked={form.featured} onChange={(event) => setForm({ ...form, featured: event.target.checked })} /> Mark as a shop favorite</label>
      <button className="button button-dark" disabled={busy}>{busy ? "Saving..." : editingId ? "Save changes" : "Add to collection"} <ArrowRight size={15} /></button>
      {editingId && <button type="button" className="admin-cancel" onClick={() => { setEditingId(""); setForm(emptyProduct); }}>Cancel editing</button>}
    </form></section><div className="admin-right"><section className="admin-panel"><div className="panel-title"><div><p className="eyebrow">ON THE SHELF</p><h2>Products</h2></div></div><div className="admin-list">{products.map((product) => <div key={product._id}><img src={product.image} alt="" /><span><b>{product.name}</b><small>{product.category} · {money(product.price)}</small></span><button className="remove-item" onClick={() => editProduct(product)} aria-label={`Edit ${product.name}`}><Pencil size={15} /></button><button className="remove-item" onClick={() => removeProduct(product._id)} aria-label={`Remove ${product.name}`}><Trash2 size={16} /></button></div>)}</div></section>
      <section className="admin-panel"><div className="panel-title"><div><p className="eyebrow">OUT IN THE WORLD</p><h2>Recent orders</h2></div></div>{orders.length === 0 ? <p className="no-orders">No orders just yet.</p> : <div className="admin-orders">{orders.map((order) => <div key={order._id} className="admin-order"><span><b>#{order._id.slice(-7).toUpperCase()}</b><small>{order.user?.name || "Customer"} · {money(order.totalPrice)}</small></span>{order.isDelivered ? <span className="order-status delivered">Delivered</span> : <button className="deliver-button" onClick={() => markDelivered(order._id)}>Mark delivered <Check size={13} /></button>}</div>)}</div>}</section></div></div>
  </main>;
}
