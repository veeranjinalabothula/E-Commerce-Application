import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sampleProducts from "./sampleProducts.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const defaultStorePath = resolve(__dirname, "store.json");

function getStorePath() {
  return process.env.LOCAL_STORE_PATH ? resolve(process.env.LOCAL_STORE_PATH) : defaultStorePath;
}

function generateId() {
  return crypto.randomBytes(12).toString("hex");
}

function roundMoney(value) {
  return Math.round(value * 100) / 100;
}

function createInitialState() {
  return {
    users: [],
    products: sampleProducts.map((product) => ({
      ...product,
      reviews: Array.isArray(product.reviews) ? product.reviews.map((review) => ({ ...review })) : [],
      numReviews: Number.isFinite(product.numReviews)
        ? product.numReviews
        : (Array.isArray(product.reviews) ? product.reviews.length : 0),
      createdAt: product.createdAt || new Date().toISOString(),
      updatedAt: product.updatedAt || new Date().toISOString(),
    })),
    orders: [],
  };
}

let writeQueue = Promise.resolve();

function withLock(fn) {
  const result = writeQueue.then(fn, fn);
  writeQueue = result.catch(() => {});
  return result;
}

async function readStoreUnlocked() {
  const filePath = getStorePath();
  try {
    const raw = await readFile(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      products: Array.isArray(parsed.products) ? parsed.products : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
    };
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
    const initial = createInitialState();
    await syncConfiguredAdmin(initial);
    await writeStoreUnlocked(initial);
    return initial;
  }
}

async function writeStoreUnlocked(state) {
  const filePath = getStorePath();
  await mkdir(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp`;
  await writeFile(tempPath, JSON.stringify(state, null, 2), "utf8");
  await rename(tempPath, filePath);
}

async function syncConfiguredAdmin(state) {
  const email = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || "");
  if (!email || password.length < 8) return;

  const existing = state.users.find((user) => user.email === email);
  const hash = await bcrypt.hash(password, 12);
  if (existing) {
    existing.name = process.env.ADMIN_NAME || existing.name || "Store Admin";
    existing.password = hash;
    existing.role = "admin";
    existing.updatedAt = new Date().toISOString();
  } else {
    state.users.push({
      _id: generateId(),
      name: process.env.ADMIN_NAME || "Store Admin",
      email,
      password: hash,
      role: "admin",
      favorites: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }
}

function hydrateUser(user) {
  if (!user) return null;
  return {
    ...user,
    id: user._id,
    favorites: Array.isArray(user.favorites) ? [...user.favorites] : [],
    matchesPassword(candidate) {
      return bcrypt.compare(candidate, user.password);
    },
  };
}

function sortProducts(items, sort) {
  const copy = [...items];
  if (sort === "price_asc") return copy.sort((a, b) => a.price - b.price);
  if (sort === "price_desc") return copy.sort((a, b) => b.price - a.price);
  if (sort === "rating") return copy.sort((a, b) => (b.rating || 0) - (a.rating || 0));
  return copy.sort((a, b) => {
    const featuredDiff = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
    if (featuredDiff !== 0) return featuredDiff;
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });
}

// Users
export async function syncAdminAccount() {
  const email = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || "");
  if (!email || password.length < 8) return false;

  return withLock(async () => {
    const state = await readStoreUnlocked();
    await syncConfiguredAdmin(state);
    await writeStoreUnlocked(state);
    return true;
  });
}

export async function findUserById(id) {
  return withLock(async () => {
    const state = await readStoreUnlocked();
    const user = state.users.find((entry) => entry._id === String(id));
    return hydrateUser(user);
  });
}

export async function findUserByEmail(email) {
  const normalized = String(email || "").trim().toLowerCase();
  return withLock(async () => {
    const state = await readStoreUnlocked();
    const user = state.users.find((entry) => entry.email === normalized);
    return hydrateUser(user);
  });
}

export async function createUser({ name, email, password, role = "customer" }) {
  const normalized = String(email || "").trim().toLowerCase();
  return withLock(async () => {
    const state = await readStoreUnlocked();
    if (state.users.some((entry) => entry.email === normalized)) {
      const error = new Error("An account with that email already exists.");
      error.code = 11000;
      error.keyPattern = { email: 1 };
      throw error;
    }
    const now = new Date().toISOString();
    const user = {
      _id: generateId(),
      name: String(name || "").trim(),
      email: normalized,
      password: await bcrypt.hash(String(password), 12),
      role,
      favorites: [],
      createdAt: now,
      updatedAt: now,
    };
    state.users.push(user);
    await writeStoreUnlocked(state);
    return hydrateUser(user);
  });
}

export async function toggleUserFavorite(userId, productId) {
  return withLock(async () => {
    const state = await readStoreUnlocked();
    const user = state.users.find((entry) => entry._id === String(userId));
    if (!user) return { errorStatus: 401, message: "Your account is no longer available." };

    const favorites = Array.isArray(user.favorites) ? user.favorites : [];
    const targetId = String(productId);
    const exists = favorites.includes(targetId);

    if (exists) {
      user.favorites = favorites.filter((id) => id !== targetId);
    } else {
      const productExists = state.products.some((product) => product._id === targetId);
      if (!productExists) {
        return { errorStatus: 404, message: "Product not found." };
      }
      user.favorites = [...favorites, targetId];
    }

    user.updatedAt = new Date().toISOString();
    await writeStoreUnlocked(state);
    return { saved: !exists, favorites: [...user.favorites] };
  });
}

// Products
export async function listProducts({ page = 1, limit = 12, sort = "featured", q = "", category = "" }) {
  return withLock(async () => {
    const state = await readStoreUnlocked();
    const query = String(q || "").trim().toLowerCase();
    const filtered = state.products.filter((product) => (
      (!query || `${product.name} ${product.description} ${product.category}`.toLowerCase().includes(query))
      && (!category || category === "All" || product.category === category)
    ));
    const sorted = sortProducts(filtered, sort);
    const start = (page - 1) * limit;
    return {
      products: sorted.slice(start, start + limit),
      page,
      pages: Math.ceil(sorted.length / limit),
      total: sorted.length,
      categories: [...new Set(state.products.map((product) => product.category))].sort(),
      storage: "local",
    };
  });
}

export async function findProductById(id) {
  return withLock(async () => {
    const state = await readStoreUnlocked();
    return state.products.find((product) => product._id === String(id)) || null;
  });
}

export async function createProduct(input) {
  return withLock(async () => {
    const state = await readStoreUnlocked();
    const now = new Date().toISOString();
    const product = {
      _id: generateId(),
      name: input.name,
      description: input.description,
      image: input.image,
      category: input.category,
      price: input.price,
      countInStock: input.countInStock,
      featured: Boolean(input.featured),
      reviews: [],
      rating: 0,
      numReviews: 0,
      createdAt: now,
      updatedAt: now,
    };
    state.products.push(product);
    await writeStoreUnlocked(state);
    return product;
  });
}

export async function updateProduct(id, input) {
  return withLock(async () => {
    const state = await readStoreUnlocked();
    const product = state.products.find((entry) => entry._id === String(id));
    if (!product) return null;
    Object.assign(product, input, { updatedAt: new Date().toISOString() });
    await writeStoreUnlocked(state);
    return product;
  });
}

export async function deleteProduct(id) {
  return withLock(async () => {
    const state = await readStoreUnlocked();
    const index = state.products.findIndex((entry) => entry._id === String(id));
    if (index === -1) return null;
    const [removed] = state.products.splice(index, 1);
    await writeStoreUnlocked(state);
    return removed;
  });
}

export async function addProductReview(productId, user, rating, comment) {
  return withLock(async () => {
    const state = await readStoreUnlocked();
    const product = state.products.find((entry) => entry._id === String(productId));
    if (!product) return { errorStatus: 404, message: "Product not found." };

    const reviews = Array.isArray(product.reviews) ? product.reviews : [];
    if (reviews.some((review) => review.user === String(user._id))) {
      return { errorStatus: 409, message: "You have already reviewed this product." };
    }

    const now = new Date().toISOString();
    reviews.push({
      _id: generateId(),
      user: String(user._id),
      name: user.name,
      rating,
      comment,
      createdAt: now,
      updatedAt: now,
    });
    product.reviews = reviews;
    product.numReviews = reviews.length;
    product.rating = Math.round(
      (reviews.reduce((sum, review) => sum + review.rating, 0) / product.numReviews) * 10
    ) / 10;
    product.updatedAt = now;
    await writeStoreUnlocked(state);
    return { product };
  });
}

// Orders
export async function createOrder({ userId, quantities, shippingAddress }) {
  return withLock(async () => {
    const state = await readStoreUnlocked();
    const items = [];

    for (const [productId, qty] of quantities.entries()) {
      const product = state.products.find((entry) => entry._id === productId);
      if (!product) {
        return { errorStatus: 400, message: "A product in your cart is no longer available." };
      }
      if (product.countInStock < qty) {
        return {
          errorStatus: 409,
          message: product.countInStock > 0
            ? `Only ${product.countInStock} left in stock for ${product.name}.`
            : `${product.name} is currently sold out.`,
        };
      }
      items.push({
        product: product._id,
        name: product.name,
        image: product.image,
        price: product.price,
        qty,
      });
    }

    for (const [productId, qty] of quantities.entries()) {
      const product = state.products.find((entry) => entry._id === productId);
      product.countInStock -= qty;
      product.updatedAt = new Date().toISOString();
    }

    const itemsPrice = roundMoney(items.reduce((sum, item) => sum + item.price * item.qty, 0));
    const shippingPrice = itemsPrice >= 75 ? 0 : 6;
    const totalPrice = roundMoney(itemsPrice + shippingPrice);
    const now = new Date().toISOString();

    const order = {
      _id: generateId(),
      user: String(userId),
      items,
      shippingAddress,
      paymentMethod: "COD",
      itemsPrice,
      shippingPrice,
      totalPrice,
      isDelivered: false,
      deliveredAt: null,
      createdAt: now,
      updatedAt: now,
    };

    state.orders.push(order);
    await writeStoreUnlocked(state);
    return { order };
  });
}

export async function listOrdersByUser(userId) {
  return withLock(async () => {
    const state = await readStoreUnlocked();
    return state.orders
      .filter((order) => order.user === String(userId))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  });
}

export async function listAllOrders() {
  return withLock(async () => {
    const state = await readStoreUnlocked();
    const usersById = new Map(state.users.map((user) => [user._id, user]));
    return state.orders
      .map((order) => {
        const user = usersById.get(order.user);
        return {
          ...order,
          user: user ? { _id: user._id, name: user.name, email: user.email } : null,
        };
      })
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  });
}

export async function markOrderDelivered(id) {
  return withLock(async () => {
    const state = await readStoreUnlocked();
    const order = state.orders.find((entry) => entry._id === String(id));
    if (!order) return null;
    const now = new Date().toISOString();
    order.isDelivered = true;
    order.deliveredAt = now;
    order.updatedAt = now;
    await writeStoreUnlocked(state);
    return order;
  });
}
