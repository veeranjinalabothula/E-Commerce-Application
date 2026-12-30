import "dotenv/config";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import compression from "compression";
import cors from "cors";
import express from "express";
import mongoose from "mongoose";
import helmet from "helmet";
import { connectDatabase } from "./config/db.js";
import { syncAdminAccount } from "./data/localStore.js";
import { isLocalStoreEnabled, isMongoConnected, requireDatabase } from "./middleware/database.js";
import { handleError, notFound } from "./middleware/errors.js";
import authRoutes from "./routes/authRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import productRoutes from "./routes/productRoutes.js";

const app = express();
const port = Number(process.env.PORT) || 5000;
let databaseReady;

const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.set("trust proxy", 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true,
}));
app.use(compression());
app.use(express.json({ limit: "1mb" }));
app.use("/api/auth", requireDatabase, authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/orders", requireDatabase, orderRoutes);
app.get("/api/health", (req, res) => res.json({
  status: "ok",
  database: isMongoConnected() ? "connected" : isLocalStoreEnabled() ? "local-store" : "unavailable",
  authConfigured: Boolean(process.env.JWT_SECRET),
}));
app.use(notFound);
app.use(handleError);

export async function initializeDatabase() {
  if (mongoose.connection.readyState === 1) return;
  if (!databaseReady) {
    databaseReady = connectDatabase().catch((error) => {
      databaseReady = null;
      throw error;
    });
  }
  return databaseReady;
}

const isDirectRun = process.argv[1]
  && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isDirectRun) {
  if (!process.env.JWT_SECRET) {
    console.error("Unable to start the API: JWT_SECRET is required. Add it to your .env file.");
    process.exit(1);
  }

  app.listen(port, () => {
    console.log(`API ready at http://localhost:${port}`);
    initializeDatabase().catch(async (error) => {
      if (isLocalStoreEnabled()) {
        console.log(`MongoDB unavailable (${error.message}); using persistent local store (backend/data/store.json).`);
        try {
          await syncAdminAccount();
        } catch (syncError) {
          console.error(`Unable to sync local admin account: ${syncError.message}`);
        }
      } else {
        console.error(`MongoDB unavailable: ${error.message}`);
      }
    });
  });
}

export default app;
