import { Router } from "express";
import Product from "../models/Product.js";
import { requireAdmin, requireUser } from "../middleware/auth.js";

const router = Router();
const editableFields = ["name", "description", "image", "category", "price", "countInStock", "featured"];

function productInput(body) {
  return Object.fromEntries(editableFields
    .filter((field) => Object.hasOwn(body, field))
    .map((field) => [field, body[field]]));
}

router.get("/", async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(24, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
    const filter = {};
    if (req.query.q) {
      const escapedQuery = String(req.query.q).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.name = { $regex: escapedQuery, $options: "i" };
    }
    if (req.query.category && req.query.category !== "All") filter.category = req.query.category;

    const [products, total, categories] = await Promise.all([
      Product.find(filter).sort({ featured: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Product.countDocuments(filter),
      Product.distinct("category"),
    ]);
    return res.json({ products, page, pages: Math.ceil(total / limit), total, categories: categories.sort() });
  } catch (error) {
    return next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found." });
    return res.json(product);
  } catch (error) {
    return next(error);
  }
});

router.post("/:id/reviews", requireUser, async (req, res, next) => {
  try {
    const rating = Number(req.body.rating);
    const comment = String(req.body.comment || "").trim();
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !comment) {
      return res.status(400).json({ message: "Choose a rating from 1 to 5 and write a review." });
    }

    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found." });
    if (product.reviews.some((review) => review.user.equals(req.user._id))) {
      return res.status(409).json({ message: "You have already reviewed this product." });
    }
    product.reviews.push({ user: req.user._id, name: req.user.name, rating, comment });
    product.numReviews = product.reviews.length;
    product.rating = product.reviews.reduce((sum, review) => sum + review.rating, 0) / product.numReviews;
    await product.save();
    return res.status(201).json({ message: "Review added.", rating: product.rating, numReviews: product.numReviews });
  } catch (error) {
    return next(error);
  }
});

router.post("/", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const product = await Product.create(productInput(req.body));
    return res.status(201).json(product);
  } catch (error) {
    return next(error);
  }
});

router.put("/:id", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const product = await Product.findByIdAndUpdate(req.params.id, productInput(req.body), {
      new: true,
      runValidators: true,
    });
    if (!product) return res.status(404).json({ message: "Product not found." });
    return res.json(product);
  } catch (error) {
    return next(error);
  }
});

router.delete("/:id", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found." });
    return res.json({ message: "Product removed." });
  } catch (error) {
    return next(error);
  }
});

export default router;
