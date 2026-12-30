import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown, ArrowRight, Check, ChevronDown, Heart, Leaf, LockKeyhole, LogOut,
  MapPin, Menu, PackageCheck, Pencil, Plus, Search, ShoppingBag, Sparkles, Star, Trash2, User, X,
} from "lucide-react";

const TOKEN_KEY = "northstar_token";
const CART_KEY = "northstar_cart";
const FAVORITES_KEY = "northstar_favorites";
const money = (value) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(value) || 0);
const padNumber = (value) => String(value).padStart(2, "0");

function readStoredArray(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [products, setProducts] = useState([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [categories, setCategories] = useState(["All"]);
  const [category, setCategory] = useState("All");
  const [sort, setSort] = useState("featured");
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [cart, setCart] = useState(() => readStoredArray(CART_KEY));
  const [guestFavorites, setGuestFavorites] = useState(() => readStoredArray(FAVORITES_KEY));
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || "");
  const [view, setView] = useState("shop");
  const [overlay, setOverlay] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [storageMode, setStorageMode] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef(null);

  const demoMode = storageMode === "demo";
  const favorites = useMemo(
    () => (user && Array.isArray(user.favorites) ? user.favorites : guestFavorites),
    [guestFavorites, user]
  );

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

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(queryInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [queryInput]);

  const loadProducts = useCallback(async (signal) => {
    setLoading(true);
    setError("");
    try {
      const showingSaved = category === "Saved";
      const params = new URLSearchParams({
        page: showingSaved ? "1" : String(page),
        limit: showingSaved ? "100" : "12",
        sort,
      });
      if (query) params.set("q", query);
      if (category !== "All" && !showingSaved) params.set("category", category);
      const data = await request(`/products?${params}`, { signal });
      const fetched = data.products || [];
      const visible = showingSaved ? fetched.filter((item) => favorites.includes(item._id)) : fetched;
      setProducts(visible);
      setTotalProducts(showingSaved ? visible.length : (data.total ?? visible.length));
      setPages(showingSaved ? 1 : Math.max(data.pages || 1, 1));
      setCategories(["All", ...(data.categories || [])]);
      setStorageMode(data.storage === "local" ? "local" : data.demoMode ? "demo" : "mongo");
    } catch (err) {
      if (err.name === "AbortError") return;
      setError(err.message);
      setStorageMode("");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [category, favorites, page, query, request, sort]);

  useEffect(() => {
    const controller = new AbortController();
    loadProducts(controller.signal);
    return () => controller.abort();
  }, [loadProducts]);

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

  useEffect(() => {
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch { /* ignore storage quota */ }
  }, [cart]);

  useEffect(() => {
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(guestFavorites)); } catch { /* ignore storage quota */ }
  }, [guestFavorites]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    function handleKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setView("shop");
        setOverlay("");
        setSelectedProduct(null);
        setMobileMenuOpen(false);
        window.requestAnimationFrame(() => {
          const input = document.getElementById("catalog-search");
          input?.scrollIntoView({ behavior: "smooth", block: "center" });
          input?.focus();
        });
      } else if (event.key === "Escape") {
        setOverlay("");
        setSelectedProduct(null);
        setMobileMenuOpen(false);
        setAccountMenuOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (!accountMenuOpen) return undefined;
    function handleOutsideClick(event) {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target)) {
        setAccountMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [accountMenuOpen]);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart]);
  const subtotal = useMemo(() => Math.round(cart.reduce((sum, item) => sum + item.price * item.qty, 0) * 100) / 100, [cart]);
  const shipping = subtotal >= 75 || subtotal === 0 ? 0 : 6;
  const total = Math.round((subtotal + shipping) * 100) / 100;

  function addToCart(product, quantity = 1) {
    const stock = Number(product.countInStock || 0);
    if (stock <= 0) {
      setNotice("This item is currently sold out");
      return;
    }
    let added = false;
    let capped = false;
    setCart((current) => {
      const found = current.find((item) => item._id === product._id);
      if (found) {
        const nextQty = Math.min(stock, 99, found.qty + quantity);
        if (nextQty === found.qty) {
          capped = true;
          return current;
        }
        added = true;
        return current.map((item) => item._id === product._id
          ? { ...item, qty: nextQty, price: product.price, name: product.name, image: product.image, countInStock: stock }
          : item);
      }
      added = true;
      return [...current, {
        _id: product._id,
        name: product.name,
        image: product.image,
        price: product.price,
        countInStock: stock,
        qty: Math.min(stock, 99, quantity),
      }];
    });
    if (capped) {
      setNotice(`Only ${stock} available in stock`);
    } else if (added) {
      setNotice(quantity > 1 ? `Added ${quantity} to your bag` : "Added to your bag");
    }
  }

  function changeQuantity(id, amount) {
    setCart((current) => current
      .map((item) => {
        if (item._id !== id) return item;
        const maxQty = Math.min(item.countInStock || 99, 99);
        const nextQty = Math.min(maxQty, item.qty + amount);
        return { ...item, qty: nextQty };
      })
      .filter((item) => item.qty > 0));
  }

  async function toggleFavorite(product) {
    const id = product._id;
    if (user && !demoMode) {
      try {
        const result = await request(`/auth/favorites/${id}`, { method: "POST" });
        setUser((current) => (current ? { ...current, favorites: result.favorites } : current));
        setNotice(result.saved ? "Saved to your favorites" : "Removed from favorites");
      } catch (err) {
        setNotice(err.message);
      }
      return;
    }

    setGuestFavorites((current) => {
      const exists = current.includes(id);
      setNotice(exists ? "Removed from favorites" : "Saved to your favorites");
      return exists ? current.filter((item) => item !== id) : [...current, id];
    });
  }

  function signOut() {
    localStorage.removeItem(TOKEN_KEY);
    setToken("");
    setUser(null);
    setAccountMenuOpen(false);
    setMobileMenuOpen(false);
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
    await loadProducts();
    setNotice(`Order placed · ${order._id.slice(-7).toUpperCase()}`);
  }

  async function openProduct(product) {
    setSelectedProduct(product);
    try {
      const fresh = await request(`/products/${product._id}`);
      setSelectedProduct(fresh);
    } catch {
      // Keep the catalog snapshot if refresh fails
    }
  }

  function goToCollection(nextCategory = "All") {
    setCategory(nextCategory);
    setPage(1);
    setView("shop");
    setMobileMenuOpen(false);
    window.requestAnimationFrame(() => {
      document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
    });
  }

  return (
    <div id="top" className="app-shell">
      <div className="announcement"><Sparkles size={13} /> A little more thoughtful. A lot more you. <span>Complimentary shipping over $75</span></div>
      <header className="site-header">
        <button className="mobile-menu icon-button" aria-label={mobileMenuOpen ? "Close menu" : "Open menu"} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>{mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}</button>
        <button className="brand" onClick={() => { setView("shop"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
          <span className="brand-mark">n.</span><span>northstar<span className="brand-dot">.</span></span>
        </button>
        <nav className={mobileMenuOpen ? "main-nav mobile-open" : "main-nav"} aria-label="Main navigation">
          <button className={view === "shop" && category !== "Saved" ? "active" : ""} onClick={() => { setCategory("All"); setPage(1); setView("shop"); setMobileMenuOpen(false); }}>Shop all</button>
          <button onClick={() => goToCollection("Home")}>Home goods</button>
          <button onClick={() => goToCollection("Accessories")}>Accessories</button>
          <button className={view === "shop" && category === "Saved" ? "active" : ""} onClick={() => goToCollection("Saved")}>Saved{favorites.length > 0 ? ` (${favorites.length})` : ""}</button>
          {user && <button className={view === "orders" ? "active" : ""} onClick={() => { setView("orders"); setMobileMenuOpen(false); }}>My orders</button>}
          {user?.role === "admin" && <button className={view === "admin" ? "active" : ""} onClick={() => { setView("admin"); setMobileMenuOpen(false); }}>Manage</button>}
          <div className="mobile-auth-actions">
            {user ? (
              <button onClick={signOut}><LogOut size={15} /> Sign out ({user.name.split(" ")[0]})</button>
            ) : (
              <button onClick={() => { setMobileMenuOpen(false); setOverlay("auth"); }}><User size={15} /> Sign in / Create account</button>
            )}
          </div>
        </nav>
        <div className="header-actions">
          <button className="icon-button search-trigger" aria-label="Search products" onClick={() => {
            setView("shop");
            window.requestAnimationFrame(() => {
              const input = document.getElementById("catalog-search");
              input?.scrollIntoView({ behavior: "smooth", block: "center" });
              input?.focus();
            });
          }}><Search size={19} /></button>
          {user ? (
            <div className="account-menu-wrap" ref={accountMenuRef}>
              <button className="account-button" aria-expanded={accountMenuOpen} aria-haspopup="menu" onClick={() => setAccountMenuOpen((open) => !open)}>
                <span className="avatar">{user.name[0]}</span>
                <span className="account-name">{user.name.split(" ")[0]}</span>
                <ChevronDown size={14} />
              </button>
              {accountMenuOpen && (
                <div className="account-dropdown" role="menu">
                  <div className="account-dropdown-head">
                    <strong>{user.name}</strong>
                    <span>{user.email}</span>
                  </div>
                  <button role="menuitem" onClick={() => { setView("orders"); setAccountMenuOpen(false); }}>My orders</button>
                  <button role="menuitem" onClick={() => { goToCollection("Saved"); setAccountMenuOpen(false); }}>Saved items ({favorites.length})</button>
                  {user.role === "admin" && (
                    <button role="menuitem" onClick={() => { setView("admin"); setAccountMenuOpen(false); }}>Store management</button>
                  )}
                  <button role="menuitem" className="dropdown-signout" onClick={signOut}><LogOut size={14} /> Sign out</button>
                </div>
              )}
            </div>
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
              {[...categories, "Saved"].map((item) => (
                <button
                  key={item}
                  className={category === item ? "category-pill selected" : "category-pill"}
                  onClick={() => { setCategory(item); setPage(1); }}
                >
                  {item === "Saved" ? `Saved${favorites.length ? ` (${favorites.length})` : ""}` : item}
                </button>
              ))}
            </div>
            <div className="catalog-controls">
              <label className="sort-select" aria-label="Sort products">
                <select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}>
                  <option value="featured">Featured</option>
                  <option value="price_asc">Price: Low to high</option>
                  <option value="price_desc">Price: High to low</option>
                  <option value="rating">Top rated</option>
                </select>
              </label>
              <label className="search-box">
                <Search size={17} />
                <input
                  id="catalog-search"
                  value={queryInput}
                  onChange={(event) => setQueryInput(event.target.value)}
                  placeholder="Find something lovely..."
                />
                {queryInput ? (
                  <button type="button" className="search-clear" aria-label="Clear search" onClick={() => { setQueryInput(""); setQuery(""); setPage(1); }}><X size={13} /></button>
                ) : (
                  <span>⌘ K</span>
                )}
              </label>
            </div>
          </div>
          {error && <div className="status-message error-message">{error} <button onClick={() => loadProducts()}>Try again</button></div>}
          {storageMode === "local" && <div className="status-message">Local store active — accounts, saved items, reviews, checkout, and orders are all saved locally in your workspace.</div>}
          {demoMode && <div className="status-message">Sample catalog mode: browsing, search, sorting, and saved items work locally. Configure MongoDB to enable accounts, reviews, checkout, and store management.</div>}
          {loading && <div className="status-message">Finding the good stuff...</div>}
          {!loading && !error && products.length === 0 && (
            <div className="empty-state">
              <span>✳</span>
              <h3>{category === "Saved" ? "No saved finds yet" : "No finds just yet"}</h3>
              <p>{category === "Saved" ? "Tap the heart on any item to keep it close." : "Try another search or category."}</p>
              <button className="button button-dark" onClick={() => { setCategory("All"); setQueryInput(""); setQuery(""); setPage(1); }}>Show all products <ArrowRight size={15} /></button>
            </div>
          )}
          <div className="product-grid">
            {products.map((product, index) => {
              const isSaved = favorites.includes(product._id);
              const outOfStock = Number(product.countInStock || 0) <= 0;
              return (
                <article className="product-card" key={product._id}>
                  <div className={`product-image product-tone-${index % 4}`}>
                    <img src={product.image} alt={product.name} loading="lazy" onClick={() => openProduct(product)} />
                    {product.featured && <span className="product-tag">SHOP FAVORITE</span>}
                    {outOfStock && <span className="product-tag sold-out-tag">SOLD OUT</span>}
                    <button
                      className={isSaved ? "favorite-button saved" : "favorite-button"}
                      aria-label={isSaved ? `Remove ${product.name} from saved` : `Save ${product.name}`}
                      aria-pressed={isSaved}
                      onClick={() => toggleFavorite(product)}
                    >
                      <Heart size={17} fill={isSaved ? "currentColor" : "none"} />
                    </button>
                    <button className="quick-add" disabled={outOfStock} onClick={() => addToCart(product)}>
                      {outOfStock ? "Sold out" : <><Plus size={16} /> Quick add</>}
                    </button>
                  </div>
                  <div className="product-info" onClick={() => openProduct(product)}>
                    <div><p className="product-category">{product.category}</p><h3>{product.name}</h3></div>
                    <strong>{money(product.price)}</strong>
                  </div>
                  <div className="product-meta">
                    <span className="rating"><Star size={13} fill="currentColor" /> {Number(product.rating || 0).toFixed(1)} <span>({product.numReviews || 0})</span></span>
                    <span>{outOfStock ? "Sold out" : product.countInStock <= 5 ? `Only ${product.countInStock} left` : "In stock"}</span>
                  </div>
                </article>
              );
            })}
          </div>
          {pages > 1 && <div className="pagination"><button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {pages}</span><button disabled={page === pages} onClick={() => setPage(page + 1)}>Next <ArrowRight size={14} /></button></div>}
          <div className="collection-footer"><span>MADE TO BE LIVED WITH</span><span>{totalProducts > 0 ? `01 — ${padNumber(totalProducts)}` : "00 — 00"}</span></div>
        </section>

        <section className="story-band">
          <div className="story-image"><img src="https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?auto=format&fit=crop&w=1200&q=85" alt="Natural textures and warm light in a home" /></div>
          <div className="story-copy"><p className="eyebrow"><span className="eyebrow-line" /> A NOTE FROM US</p><h2>Less, but<br /><em>more meaningful.</em></h2><p>We believe the things you live with should feel like you. So we look for useful objects, good materials, and the kind of details that make an ordinary Tuesday feel a little special.</p><button className="text-link" onClick={() => setOverlay("story")}>A little about us <ArrowRight size={16} /></button><span className="story-scribble">keep the<br />good stuff <span>↗</span></span></div>
        </section>
      </main>}

      {view === "orders" && <OrdersView request={request} onSignIn={() => setOverlay("auth")} onExplore={() => setView("shop")} />}
      {view === "admin" && user?.role === "admin" && <AdminView request={request} onChanged={() => loadProducts()} />}

      <footer className="site-footer">
        <div className="footer-top"><div><a className="brand footer-brand" href="#top" onClick={(event) => { event.preventDefault(); setView("shop"); window.scrollTo({ top: 0, behavior: "smooth" }); }}><span className="brand-mark">n.</span><span>northstar<span className="brand-dot">.</span></span></a><p>Good things for the everyday.<br />Found with care, kept for a while.</p></div><div className="footer-links"><div><b>Explore</b><button onClick={() => goToCollection("All")}>Shop all</button><button onClick={() => goToCollection("Home")}>Home goods</button><button onClick={() => goToCollection("Accessories")}>Accessories</button></div><div><b>Need a hand?</b><a href="mailto:hello@northstar.store">Get in touch</a><button onClick={() => setNotice("Shipping is complimentary on orders over $75.")}>Shipping info</button><button onClick={() => (user ? setView("orders") : setOverlay("auth"))}>{user ? "Your orders" : "Your account"}</button></div></div></div>
        <div className="footer-bottom"><span>© 2026 NORTHSTAR GOODS. MADE FOR THE EVERYDAY.</span><span>THOUGHTFULLY FOUND · ALWAYS</span><button className="footer-social" onClick={() => setOverlay("story")}>OUR STORY &nbsp; ↗</button></div>
      </footer>

      {overlay === "cart" && <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setOverlay(""); }}><aside className="drawer" aria-label="Shopping bag">
        <div className="drawer-head"><div><p className="eyebrow">YOUR LITTLE COLLECTION</p><h2>Your bag <span>({cartCount})</span></h2></div><button className="icon-button" onClick={() => setOverlay("")} aria-label="Close bag"><X /></button></div>
        {cart.length === 0 ? <div className="cart-empty"><span className="empty-bag"><ShoppingBag size={25} /></span><h3>Room for something good.</h3><p>Your bag is taking a little breather.</p><button className="button button-dark" onClick={() => { setOverlay(""); setView("shop"); }}>Explore the collection <ArrowRight size={16} /></button></div> : <>
          <div className="cart-items">{cart.map((item) => <div className="cart-item" key={item._id}><img src={item.image} alt={item.name} /><div className="cart-item-copy"><p>{item.name}</p><span>{money(item.price)}</span><div className="quantity"><button onClick={() => changeQuantity(item._id, -1)} aria-label="Decrease quantity">−</button><span>{item.qty}</span><button disabled={item.countInStock && item.qty >= item.countInStock} onClick={() => changeQuantity(item._id, 1)} aria-label="Increase quantity">+</button></div></div><button className="remove-item" onClick={() => changeQuantity(item._id, -item.qty)} aria-label={`Remove ${item.name}`}><Trash2 size={16} /></button></div>)}</div>
          <div className="cart-summary"><div className="shipping-meter"><span>{subtotal >= 75 ? "You've unlocked complimentary shipping!" : `You're ${money(75 - subtotal)} away from complimentary shipping`}</span><div><i style={{ width: `${Math.min(subtotal / 75 * 100, 100)}%` }} /></div></div><div className="summary-row"><span>Subtotal</span><strong>{money(subtotal)}</strong></div><div className="summary-row"><span>Shipping</span><strong>{shipping === 0 ? "Complimentary" : money(shipping)}</strong></div><div className="summary-row summary-total"><span>Total</span><strong>{money(total)}</strong></div><button className="button button-dark checkout-button" onClick={() => { if (!user) setOverlay("auth"); else setOverlay("checkout"); }}>Continue to checkout <ArrowRight size={16} /></button><p className="cart-safe"><LockKeyhole size={13} /> Secure checkout · Cash on delivery</p></div>
        </>}
      </aside></div>}

      {selectedProduct && (
        <ProductModal
          product={selectedProduct}
          isSaved={favorites.includes(selectedProduct._id)}
          user={user}
          demoMode={demoMode}
          request={request}
          onClose={() => setSelectedProduct(null)}
          onAddToCart={addToCart}
          onToggleFavorite={() => toggleFavorite(selectedProduct)}
          onSignIn={() => { setSelectedProduct(null); setOverlay("auth"); }}
          onReviewed={(updatedProduct) => {
            setSelectedProduct(updatedProduct);
            loadProducts();
            setNotice("Thank you for your review");
          }}
        />
      )}

      {overlay === "story" && (
        <div className="overlay centered" onMouseDown={(event) => { if (event.target === event.currentTarget) setOverlay(""); }}>
          <section className="auth-card story-modal">
            <button className="modal-close icon-button" onClick={() => setOverlay("")} aria-label="Close"><X /></button>
            <p className="eyebrow"><span className="eyebrow-line" /> OUR STORY</p>
            <h2>Designed for slow mornings and <em>lived-in</em> spaces.</h2>
            <p className="story-modal-copy">Northstar started with a simple belief: everyday objects should feel calm, useful, and made to last beyond a single season.</p>
            <p className="story-modal-copy">We curate small batches of home goods, carryalls, apparel, and stationery from thoughtful makers—packed carefully and shipped free on orders over $75 with cash on delivery.</p>
            <div className="story-values">
              <div><strong>Small-batch</strong><span>Curated pieces chosen for quality over clutter.</span></div>
              <div><strong>Honest materials</strong><span>Cotton, stoneware, flax linen, and solid brass.</span></div>
            </div>
            <button className="button button-dark form-submit" onClick={() => { setOverlay(""); goToCollection("All"); }}>Explore the collection <ArrowRight size={16} /></button>
          </section>
        </div>
      )}

      {overlay === "auth" && <AuthModal onClose={() => setOverlay("")} onSuccess={authenticated} />}
      {overlay === "checkout" && (
        <CheckoutModal
          user={user}
          cart={cart}
          subtotal={subtotal}
          shipping={shipping}
          total={total}
          onClose={() => setOverlay("")}
          onSubmit={placeOrder}
        />
      )}
      {notice && <div className="toast" role="status"><span><Check size={15} /></span>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={15} /></button></div>}
    </div>
  );
}

function ProductModal({
  product, isSaved, user, demoMode, request, onClose, onAddToCart, onToggleFavorite, onSignIn, onReviewed,
}) {
  const [qty, setQty] = useState(1);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);

  const stock = Number(product.countInStock || 0);
  const outOfStock = stock <= 0;
  const reviews = Array.isArray(product.reviews) ? product.reviews : [];

  useEffect(() => {
    setQty(1);
    setReviewError("");
  }, [product._id]);

  async function submitReview(event) {
    event.preventDefault();
    setReviewBusy(true);
    setReviewError("");
    try {
      const result = await request(`/products/${product._id}/reviews`, {
        method: "POST",
        body: JSON.stringify({ rating: Number(rating), comment }),
      });
      setComment("");
      setRating(5);
      onReviewed(result.product || {
        ...product,
        rating: result.rating,
        numReviews: result.numReviews,
      });
    } catch (err) {
      setReviewError(err.message);
    } finally {
      setReviewBusy(false);
    }
  }

  return (
    <div className="overlay centered" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="product-modal" role="dialog" aria-modal="true" aria-labelledby="product-modal-title">
        <button className="modal-close icon-button" onClick={onClose} aria-label="Close product details"><X /></button>
        <div className="product-modal-grid">
          <div className="product-modal-media">
            <img src={product.image} alt={product.name} />
            {product.featured && <span className="product-tag">SHOP FAVORITE</span>}
          </div>
          <div className="product-modal-body">
            <p className="product-category">{product.category}</p>
            <h2 id="product-modal-title">{product.name}</h2>
            <div className="product-modal-price-row">
              <strong>{money(product.price)}</strong>
              <span className="rating"><Star size={14} fill="currentColor" /> {Number(product.rating || 0).toFixed(1)} <span>({product.numReviews || reviews.length})</span></span>
            </div>
            <p className="product-modal-description">{product.description}</p>
            <p className="product-modal-stock">{outOfStock ? "Currently sold out" : `${stock} available in stock`}</p>

            <div className="product-modal-actions">
              <div className="quantity modal-qty">
                <button disabled={outOfStock || qty <= 1} onClick={() => setQty((n) => Math.max(1, n - 1))} aria-label="Decrease quantity">−</button>
                <span>{qty}</span>
                <button disabled={outOfStock || qty >= stock} onClick={() => setQty((n) => Math.min(stock, n + 1))} aria-label="Increase quantity">+</button>
              </div>
              <button className="button button-dark modal-add-btn" disabled={outOfStock} onClick={() => { onAddToCart(product, qty); onClose(); }}>
                {outOfStock ? "Sold out" : `Add to bag · ${money(product.price * qty)}`}
              </button>
              <button className={isSaved ? "icon-outline saved" : "icon-outline"} onClick={onToggleFavorite} aria-label={isSaved ? "Remove from saved" : "Save item"}>
                <Heart size={18} fill={isSaved ? "currentColor" : "none"} />
              </button>
            </div>

            <div className="reviews-section">
              <h3>Customer reviews</h3>
              {reviews.length === 0 ? (
                <p className="reviews-empty">No reviews yet. Be the first to share your thoughts.</p>
              ) : (
                <div className="reviews-list">
                  {reviews.map((review, idx) => (
                    <div key={review._id || idx} className="review-item">
                      <div className="review-head">
                        <b>{review.name}</b>
                        <span className="rating"><Star size={11} fill="currentColor" /> {review.rating}</span>
                      </div>
                      <p>{review.comment}</p>
                    </div>
                  ))}
                </div>
              )}

              {demoMode ? (
                <p className="reviews-note">Start MongoDB to post new customer reviews.</p>
              ) : !user ? (
                <p className="reviews-note"><button type="button" onClick={onSignIn}>Sign in</button> to leave a review for this product.</p>
              ) : (
                <form className="review-form" onSubmit={submitReview}>
                  <div className="review-form-row">
                    <label>Rating
                      <select value={rating} onChange={(event) => setRating(Number(event.target.value))}>
                        {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} star{value === 1 ? "" : "s"}</option>)}
                      </select>
                    </label>
                  </div>
                  <label>Your review
                    <textarea required rows="2" maxLength={500} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Share how you use it..." />
                  </label>
                  {reviewError && <p className="form-error">{reviewError}</p>}
                  <button className="button button-dark" disabled={reviewBusy}>{reviewBusy ? "Posting..." : "Post review"}</button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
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
      const data = await response.json().catch(() => ({}));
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

function CheckoutModal({ user, cart, subtotal, shipping, total, onClose, onSubmit }) {
  const [form, setForm] = useState({ fullName: user?.name || "", line1: "", city: "", postalCode: "", country: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try { await onSubmit(form); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return <div className="overlay centered" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="auth-card checkout-card">
    <button className="modal-close icon-button" onClick={onClose} aria-label="Close"><X /></button><p className="eyebrow">ALMOST YOURS</p><h2>Where should it go?</h2><p className="auth-intro">Your order ships with care. Payment is collected on delivery.</p>
    <div className="checkout-summary">
      <span>{cart.reduce((sum, item) => sum + item.qty, 0)} item(s) · Subtotal {money(subtotal)} · Shipping {shipping === 0 ? "Free" : money(shipping)}</span>
      <strong>Total {money(total)}</strong>
    </div>
    <form onSubmit={submit} className="form-stack">
      {[["fullName", "Full name"], ["line1", "Street address"], ["city", "City"], ["postalCode", "Postal code"], ["country", "Country"]].map(([key, label]) => <label key={key}>{label}<input required value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>)}
      {error && <p className="form-error">{error}</p>}
      <button className="button button-dark form-submit" disabled={busy}>{busy ? "Placing your order..." : `Place order · ${money(total)} COD`} <ArrowRight size={16} /></button>
    </form>
  </section></div>;
}

function OrdersView({ request, onSignIn, onExplore }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    request("/orders/mine")
      .then(setOrders)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [request]);

  return <main className="account-page"><p className="eyebrow"><span className="eyebrow-line" /> YOUR NORTHSTAR ACCOUNT</p><h1>Your <em>orders.</em></h1><p className="account-lead">A little record of the good things headed your way.</p>
    {loading ? <div className="status-message">Loading your orders...</div> : error ? <div className="status-message error-message">{error}<button onClick={onSignIn}>Sign in</button></div> : orders.length === 0 ? <div className="empty-state"><span>✳</span><h3>Nothing on its way (yet).</h3><p>When you place an order, you'll find it here.</p><button className="button button-dark" onClick={onExplore}>Find something good <ArrowRight size={15} /></button></div> : <div className="orders-list">{orders.map((order) => <article key={order._id} className="order-card"><div className="order-card-head"><div><span>ORDER {order._id.slice(-7).toUpperCase()}</span><p>Placed {new Date(order.createdAt).toLocaleDateString()}{order.isDelivered && order.deliveredAt ? ` · Delivered ${new Date(order.deliveredAt).toLocaleDateString()}` : ""}</p></div><span className={order.isDelivered ? "order-status delivered" : "order-status"}>{order.isDelivered ? "Delivered" : "On its way"}</span></div><div className="order-products">{order.items.map((item) => <div key={item.product}><img src={item.image} alt={item.name} /><span>{item.name} <i>× {item.qty}</i></span><strong>{money(item.price * item.qty)}</strong></div>)}</div>{order.shippingAddress && <p className="order-address"><MapPin size={12} /> {order.shippingAddress.fullName}, {order.shippingAddress.line1}, {order.shippingAddress.city} {order.shippingAddress.postalCode}, {order.shippingAddress.country}</p>}<div className="order-total"><span>Cash on delivery · Shipping {order.shippingPrice === 0 ? "Free" : money(order.shippingPrice)}</span><strong>Total {money(order.totalPrice)}</strong></div></article>)}</div>}
  </main>;
}

function AdminView({ request, onChanged }) {
  const emptyProduct = { name: "", description: "", image: "", category: "", price: "", countInStock: "", featured: false };
  const [form, setForm] = useState(emptyProduct);
  const [products, setProducts] = useState([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [catalog, allOrders] = await Promise.all([request("/products?limit=100"), request("/orders")]);
      setProducts(catalog.products || []);
      setTotalProducts(catalog.total ?? (catalog.products || []).length);
      setOrders(allOrders || []);
      setError("");
    } catch (err) { setError(err.message); } finally { setLoading(false); }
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
      setConfirmDeleteId("");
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
    <div className="admin-stats"><div><span>PRODUCTS</span><strong>{totalProducts}</strong></div><div><span>ORDERS</span><strong>{orders.length}</strong></div><div><span>TO DELIVER</span><strong>{orders.filter((order) => !order.isDelivered).length}</strong></div></div>
    {loading && products.length === 0 ? <div className="status-message">Loading your workroom...</div> : <div className="admin-layout"><section className="admin-panel"><div className="panel-title"><div><p className="eyebrow">{editingId ? "REFINE THE COLLECTION" : "GROW THE COLLECTION"}</p><h2>{editingId ? "Edit product" : "Add a product"}</h2></div>{editingId ? <Pencil size={18} /> : <Plus size={20} />}</div><form className="form-stack admin-form" onSubmit={saveProduct}>
      <label>Product name<input required maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <label>Description<textarea required maxLength={2000} rows="3" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
      <label>Image URL<input required type="url" value={form.image} onChange={(event) => setForm({ ...form, image: event.target.value })} /></label>
      <div className="form-row"><label>Category<input required value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /></label><label>Price ($)<input required type="number" min="0" step="0.01" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} /></label></div>
      <label>Units in stock<input required type="number" min="0" step="1" value={form.countInStock} onChange={(event) => setForm({ ...form, countInStock: event.target.value })} /></label>
      <label className="checkbox-label"><input type="checkbox" checked={form.featured} onChange={(event) => setForm({ ...form, featured: event.target.checked })} /> Mark as a shop favorite</label>
      <button className="button button-dark" disabled={busy}>{busy ? "Saving..." : editingId ? "Save changes" : "Add to collection"} <ArrowRight size={15} /></button>
      {editingId && <button type="button" className="admin-cancel" onClick={() => { setEditingId(""); setForm(emptyProduct); }}>Cancel editing</button>}
    </form></section><div className="admin-right"><section className="admin-panel"><div className="panel-title"><div><p className="eyebrow">ON THE SHELF</p><h2>Products</h2></div></div><div className="admin-list">{products.map((product) => <div key={product._id}><img src={product.image} alt={product.name} /><span><b>{product.name}</b><small>{product.category} · {money(product.price)} · {product.countInStock > 0 ? `${product.countInStock} in stock` : "Sold out"}</small></span><button className="remove-item" onClick={() => editProduct(product)} aria-label={`Edit ${product.name}`}><Pencil size={15} /></button>{confirmDeleteId === product._id ? <span className="confirm-delete"><button className="deliver-button danger-button" onClick={() => removeProduct(product._id)}>Delete</button><button className="admin-cancel inline-cancel" onClick={() => setConfirmDeleteId("")}>Cancel</button></span> : <button className="remove-item" onClick={() => setConfirmDeleteId(product._id)} aria-label={`Remove ${product.name}`}><Trash2 size={16} /></button>}</div>)}</div></section>
      <section className="admin-panel"><div className="panel-title"><div><p className="eyebrow">OUT IN THE WORLD</p><h2>Recent orders</h2></div></div>{orders.length === 0 ? <p className="no-orders">No orders just yet.</p> : <div className="admin-orders">{orders.map((order) => <div key={order._id} className="admin-order"><span><b>#{order._id.slice(-7).toUpperCase()}</b><small>{order.user?.name || "Customer"}{order.user?.email ? ` (${order.user.email})` : ""} · {money(order.totalPrice)}</small>{order.shippingAddress && <small className="admin-order-address">{order.shippingAddress.line1}, {order.shippingAddress.city} {order.shippingAddress.postalCode}, {order.shippingAddress.country}</small>}{Array.isArray(order.items) && order.items.length > 0 && <small>{order.items.map((item) => `${item.name} ×${item.qty}`).join(", ")}</small>}</span>{order.isDelivered ? <span className="order-status delivered">Delivered</span> : <button className="deliver-button" onClick={() => markDelivered(order._id)}>Mark delivered <Check size={13} /></button>}</div>)}</div>}</section></div></div>}
  </main>;
}
