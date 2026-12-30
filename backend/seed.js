import "dotenv/config";
import mongoose from "mongoose";
import { connectDatabase } from "./config/db.js";
import products from "./data/sampleProducts.js";
import Product from "./models/Product.js";
import User from "./models/User.js";

const adminEmail = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const adminPassword = String(process.env.ADMIN_PASSWORD || "");

if (!adminEmail || adminPassword.length < 8) {
  console.error("Seeding failed: Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 8 characters) in your .env file.");
  process.exit(1);
}

try {
  await connectDatabase();
  await Product.deleteMany({});
  await Product.insertMany(products.map(({ reviews, ...product }) => ({
    ...product,
    reviews: [],
    numReviews: 0,
  })));

  const administrator = await User.findOne({ email: adminEmail }).select("+password") || new User({ email: adminEmail });
  administrator.name = process.env.ADMIN_NAME || "Store Admin";
  administrator.email = adminEmail;
  administrator.password = adminPassword;
  administrator.role = "admin";
  await administrator.save();
  console.log("Sample catalog and administrator account created.");
} catch (error) {
  console.error(`Seeding failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
