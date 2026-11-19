import "dotenv/config";
import mongoose from "mongoose";
import { connectDatabase } from "./config/db.js";
import Product from "./models/Product.js";
import User from "./models/User.js";

const products = [
  {
    name: "Arc Desk Lamp",
    description: "A sculptural, adjustable light for late-night reading and slow mornings.",
    image: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=85",
    category: "Home",
    price: 89,
    countInStock: 18,
    rating: 4.8,
    featured: true,
  },
  {
    name: "Everyday Canvas Tote",
    description: "A sturdy organic-cotton carryall with room for all the everyday essentials.",
    image: "https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=900&q=85",
    category: "Accessories",
    price: 34,
    countInStock: 32,
    rating: 4.6,
  },
  {
    name: "Stoneware Coffee Set",
    description: "Two hand-finished cups with a soft matte glaze and a comfortable rounded shape.",
    image: "https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=900&q=85",
    category: "Home",
    price: 52,
    countInStock: 11,
    rating: 4.9,
    featured: true,
  },
  {
    name: "Weekend Knit",
    description: "A relaxed, breathable knit layer designed to become a wardrobe favorite.",
    image: "https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=900&q=85",
    category: "Apparel",
    price: 78,
    countInStock: 15,
    rating: 4.7,
  },
  {
    name: "Field Notes Journal",
    description: "Lay-flat recycled paper pages ready for lists, sketches, plans, and ideas.",
    image: "https://images.unsplash.com/photo-1531346878377-a5be20888e57?auto=format&fit=crop&w=900&q=85",
    category: "Stationery",
    price: 22,
    countInStock: 44,
    rating: 4.5,
  },
  {
    name: "Sunday Market Basket",
    description: "A lightweight woven basket for market finds, picnics, and weekend escapes.",
    image: "https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=900&q=85",
    category: "Accessories",
    price: 46,
    countInStock: 20,
    rating: 4.8,
    featured: true,
  },
];

if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
  console.error("Seeding failed: Set ADMIN_EMAIL and ADMIN_PASSWORD in your .env file.");
  process.exit(1);
}

try {
  await connectDatabase();
  await Product.deleteMany({});
  await Product.insertMany(products);

  const email = process.env.ADMIN_EMAIL.toLowerCase();
  const administrator = await User.findOne({ email }).select("+password") || new User({ email });
  administrator.name = process.env.ADMIN_NAME || "Store Admin";
  administrator.email = email;
  administrator.password = process.env.ADMIN_PASSWORD;
  administrator.role = "admin";
  await administrator.save();
  console.log("Sample catalog and administrator account created.");
} catch (error) {
  console.error(`Seeding failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
