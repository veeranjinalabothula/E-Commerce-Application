import mongoose from "mongoose";

export function isMongoConnected() {
  return mongoose.connection.readyState === 1;
}

export function isLocalStoreEnabled() {
  return process.env.VERCEL !== "1" && process.env.NODE_ENV !== "production";
}

export function requireDatabase(req, res, next) {
  if (isMongoConnected() || isLocalStoreEnabled()) {
    return next();
  }
  return res.status(503).json({
    message: "Database is currently unavailable. Please configure MONGO_URI and try again.",
  });
}
