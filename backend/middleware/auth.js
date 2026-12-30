import jwt from "jsonwebtoken";
import { findUserById } from "../data/localStore.js";
import User from "../models/User.js";
import { isLocalStoreEnabled, isMongoConnected } from "./database.js";

export async function requireUser(req, res, next) {
  const token = req.headers.authorization?.startsWith("Bearer ")
    ? req.headers.authorization.slice(7)
    : null;

  if (!token) return res.status(401).json({ message: "Please sign in to continue." });
  if (!process.env.JWT_SECRET) {
    return res.status(500).json({ message: "Authentication is not configured on this server." });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    let user = null;
    if (isMongoConnected()) {
      user = await User.findById(payload.sub);
    } else if (isLocalStoreEnabled()) {
      user = await findUserById(payload.sub);
    } else {
      return res.status(503).json({ message: "Database is currently unavailable." });
    }
    if (!user) return res.status(401).json({ message: "Your account is no longer available." });
    req.user = user;
    return next();
  } catch (error) {
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
      return res.status(401).json({ message: "Your session has expired. Please sign in again." });
    }
    return next(error);
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ message: "Administrator access is required." });
  }
  return next();
}
