import { Router } from "express";
import mongoose from "mongoose";
import {
  addProductReview as addLocalProductReview,
  createProduct as createLocalProduct,
  deleteProduct as deleteLocalProduct,
  findProductById as findLocalProductById,
  listProducts as listLocalProducts,
  updateProduct as updateLocalProduct,
} from "../data/localStore.js";
import Product from "../models/Product.js";
import sampleProducts from "../data/sampleProducts.js";
import { isLocalStoreEnabled, isMongoConnected, requireDatabase } from "../middleware/database.js";
import { requireAdmin, requireUser } from "../middleware/auth.js";

const router = Router();
const editableFields = ["name", "description", "image", "category", "price", "countInStock", "featured"];

function isValidImageUrl(value) {
  try {
    const parsed = new URL(String(value || "").trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function validateProductPayload(body, { partial = false } = {}) {
  const input = {};
  const errors = [];

  for (const field of editableFields) {
    if (!Object.hasOwn(body, field)) {
      if (!partial && field !== "featured") {
        errors.push(`${field} is required.`);
      }
      continue;
    }

    const value = body[field];
    if (field === "name" || field === "description" || field === "category") {
      const trimmed = String(value || "").trim();
      if (!trimmed) {
        errors.push(`${field} cannot be empty.`);
      } else {
        input[field] = trimmed;
      }
    } else if (field === "image") {
      const trimmed = String(value || "").trim();
      if (!isValidImageUrl(trimmed)) {
        errors.push("Image must be a valid http or https URL.");
      } else {
        input[field] = trimmed;
      }
    } else if (field === "price") {
      const num = Number(value);
      if (!Number.isFinite(num) || num < 0) {
        errors.push("Price must be a non-negative number.");
      } else {
        input[field] = Math.round(num * 100) / 100;
      }
    } else if (field === "countInStock") {
      const num = Number(value);
      if (!Number.isInteger(num) || num < 0) {
        errors.push("Stock count must be a non-negative whole number.");
      } else {
        input[field] = num;
      }
    } else if (field === "featured") {
      input[field] = Boolean(value);
    }
  }

  return { input, error: errors[0] || null };
}

function sortProductsSample(items, sort) {
  const copy = [...items];
  if (sort === "price_asc") return copy.sort((a, b) => a.price - b.price);
  if (sort === "price_desc") return copy.sort((a, b) => b.price - a.price);
  if (sort === "rating") return copy.sort((a, b) => (b.rating || 0) - (a.rating || 0));
  return copy.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
}

function mongoSort(sort) {
  if (sort === "price_asc") return { price: 1, createdAt: -1 };
  if (sort === "price_desc") return { price: -1, createdAt: -1 };
  if (sort === "rating") return { rating: -1, numReviews: -1, createdAt: -1 };
  return { featured: -1, createdAt: -1 };
}

router.get("/", async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
    const sort = String(req.query.sort || "featured");

    if (!isMongoConnected()) {
      if (isLocalStoreEnabled()) {
        const result = await listLocalProducts({
          page,
          limit,
          sort,
          q: req.query.q,
          category: req.query.category,
        });
        return res.json(result);
      }

      const query = String(req.query.q || "").trim().toLowerCase();
      const category = String(req.query.category || "");
      const filtered = sampleProducts.filter((product) => (
        (!query || `${product.name} ${product.description} ${product.category}`.toLowerCase().includes(query))
        && (!category || category === "All" || product.category === category)
      ));
      const sorted = sortProductsSample(filtered, sort);
      const start = (page - 1) * limit;
      return res.json({
        products: sorted.slice(start, start + limit),
        page,
        pages: Math.ceil(sorted.length / limit),
        total: sorted.length,
        categories: [...new Set(sampleProducts.map((product) => product.category))].sort(),
        demoMode: true,
      });
    }

    const filter = {};
    if (req.query.q) {
      const escapedQuery = String(req.query.q).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (escapedQuery) {
        filter.$or = [
          { name: { $regex: escapedQuery, $options: "i" } },
          { description: { $regex: escapedQuery, $options: "i" } },
          { category: { $regex: escapedQuery, $options: "i" } },
        ];
      }
    }
    if (req.query.category && req.query.category !== "All") filter.category = String(req.query.category);

    const [products, total, categories] = await Promise.all([
      Product.find(filter).sort(mongoSort(sort)).skip((page - 1) * limit).limit(limit),
      Product.countDocuments(filter),
      Product.distinct("category"),
    ]);
    return res.json({ products, page, pages: Math.ceil(total / limit), total, categories: categories.sort() });
  } catch (error) {
    return next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  if (!isMongoConnected()) {
    try {
      const product = isLocalStoreEnabled()
        ? await findLocalProductById(req.params.id)
        : sampleProducts.find((item) => item._id === req.params.id);
      if (!product) return res.status(404).json({ message: "Product not found." });
      return res.json(product);
    } catch (error) {
      return next(error);
    }
  }

  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Product not found." });
    }
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found." });
    return res.json(product);
  } catch (error) {
    return next(error);
  }
});

router.use(requireDatabase);

router.post("/:id/reviews", requireUser, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Product not found." });
    }
    const rating = Number(req.body?.rating);
    const comment = String(req.body?.comment || "").trim();
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !comment) {
      return res.status(400).json({ message: "Choose a rating from 1 to 5 and write a review." });
    }

    if (!isMongoConnected()) {
      const result = await addLocalProductReview(req.params.id, req.user, rating, comment);
      if (result.errorStatus) {
        return res.status(result.errorStatus).json({ message: result.message });
      }
      return res.status(201).json({
        message: "Review added.",
        rating: result.product.rating,
        numReviews: result.product.numReviews,
        product: result.product,
      });
    }

    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found." });
    if (product.reviews.some((review) => review.user.equals(req.user._id))) {
      return res.status(409).json({ message: "You have already reviewed this product." });
    }
    product.reviews.push({ user: req.user._id, name: req.user.name, rating, comment });
    product.numReviews = product.reviews.length;
    product.rating = Math.round(
      (product.reviews.reduce((sum, review) => sum + review.rating, 0) / product.numReviews) * 10
    ) / 10;
    await product.save();
    return res.status(201).json({
      message: "Review added.",
      rating: product.rating,
      numReviews: product.numReviews,
      product,
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const { input, error } = validateProductPayload(req.body || {});
    if (error) return res.status(400).json({ message: error });
    const product = isMongoConnected()
      ? await Product.create(input)
      : await createLocalProduct(input);
    return res.status(201).json(product);
  } catch (error) {
    return next(error);
  }
});

router.put("/:id", requireUser, requireAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Product not found." });
    }
    const { input, error } = validateProductPayload(req.body || {}, { partial: true });
    if (error) return res.status(400).json({ message: error });
    const product = isMongoConnected()
      ? await Product.findByIdAndUpdate(req.params.id, input, {
          new: true,
          runValidators: true,
        })
      : await updateLocalProduct(req.params.id, input);
    if (!product) return res.status(404).json({ message: "Product not found." });
    return res.json(product);
  } catch (error) {
    return next(error);
  }
});

router.delete("/:id", requireUser, requireAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Product not found." });
    }
    const product = isMongoConnected()
      ? await Product.findByIdAndDelete(req.params.id)
      : await deleteLocalProduct(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found." });
    return res.json({ message: "Product removed." });
  } catch (error) {
    return next(error);
  }
});

export default router;
