import "dotenv/config";
import compression from "compression";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { connectDatabase } from "./config/db.js";
import { handleError, notFound } from "./middleware/errors.js";
import authRoutes from "./routes/authRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import productRoutes from "./routes/productRoutes.js";

const app = express();
const port = Number(process.env.PORT) || 5000;

if (!process.env.JWT_SECRET) {
  console.error("Unable to start the API: JWT_SECRET is required. Add it to your .env file.");
  process.exit(1);
}

app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  credentials: true,
}));
app.use(compression());
app.use(express.json({ limit: "1mb" }));
app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 100 }));
app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/orders", orderRoutes);
app.get("/api/health", (req, res) => res.json({ status: "ok" }));
app.use(notFound);
app.use(handleError);

try {
  await connectDatabase();
  app.listen(port, () => console.log(`API ready at http://localhost:${port}`));
} catch (error) {
  console.error(`Unable to start the API: ${error.message}`);
  process.exitCode = 1;
}
