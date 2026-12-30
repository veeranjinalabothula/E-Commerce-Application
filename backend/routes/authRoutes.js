import { Router } from "express";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import {
  createUser as createLocalUser,
  findUserByEmail as findLocalUserByEmail,
  toggleUserFavorite as toggleLocalUserFavorite,
} from "../data/localStore.js";
import Product from "../models/Product.js";
import User from "../models/User.js";
import { requireUser } from "../middleware/auth.js";
import { isLocalStoreEnabled, isMongoConnected } from "../middleware/database.js";

const router = Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Too many authentication attempts. Please try again shortly." },
});

function createToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is required. Add it to your .env file.");
  }
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    favorites: Array.isArray(user.favorites) ? user.favorites.map((id) => String(id)) : [],
  };
}

router.post("/register", authLimiter, async (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!name || !emailPattern.test(email) || password.length < 8) {
      return res.status(400).json({ message: "Enter your name, a valid email, and a password of at least 8 characters." });
    }

    const user = isMongoConnected()
      ? await User.create({ name, email, password })
      : isLocalStoreEnabled()
        ? await createLocalUser({ name, email, password })
        : null;

    if (!user) {
      return res.status(503).json({ message: "Database is currently unavailable." });
    }
    return res.status(201).json({ token: createToken(user), user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.post("/login", authLimiter, async (req, res, next) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!emailPattern.test(email) || !password) {
      return res.status(401).json({ message: "Email or password is incorrect." });
    }

    const user = isMongoConnected()
      ? await User.findOne({ email }).select("+password")
      : isLocalStoreEnabled()
        ? await findLocalUserByEmail(email)
        : null;

    if (!user || !(await user.matchesPassword(password))) {
      return res.status(401).json({ message: "Email or password is incorrect." });
    }
    return res.json({ token: createToken(user), user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.get("/me", requireUser, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

router.post("/favorites/:productId", requireUser, async (req, res, next) => {
  try {
    const { productId } = req.params;
    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({ message: "Invalid product identifier." });
    }

    if (!isMongoConnected()) {
      if (!isLocalStoreEnabled()) {
        return res.status(503).json({ message: "Database is currently unavailable." });
      }
      const result = await toggleLocalUserFavorite(req.user.id, productId);
      if (result.errorStatus) {
        return res.status(result.errorStatus).json({ message: result.message });
      }
      return res.json(result);
    }

    const currentFavorites = Array.isArray(req.user.favorites)
      ? req.user.favorites.map((id) => String(id))
      : [];
    const exists = currentFavorites.includes(productId);

    if (exists) {
      req.user.favorites = currentFavorites.filter((id) => id !== productId);
    } else {
      const productExists = await Product.exists({ _id: productId });
      if (!productExists) {
        return res.status(404).json({ message: "Product not found." });
      }
      req.user.favorites = [...currentFavorites, productId];
    }

    await req.user.save();
    return res.json({
      saved: !exists,
      favorites: req.user.favorites.map((id) => String(id)),
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
