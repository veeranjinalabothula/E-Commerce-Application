import { Router } from "express";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import { requireAdmin, requireUser } from "../middleware/auth.js";

const router = Router();

router.post("/", requireUser, async (req, res, next) => {
  try {
    const incoming = Array.isArray(req.body.items) ? req.body.items : [];
    const address = req.body.shippingAddress || {};
    const addressFields = ["fullName", "line1", "city", "postalCode", "country"];
    if (!incoming.length || addressFields.some((field) => !String(address[field] || "").trim())) {
      return res.status(400).json({ message: "Add at least one item and complete all shipping address fields." });
    }

    const quantities = new Map();
    for (const item of incoming) {
      const qty = Number(item.qty);
      if (!item.product || !Number.isInteger(qty) || qty < 1 || qty > 99) {
        return res.status(400).json({ message: "One or more cart items are invalid." });
      }
      quantities.set(String(item.product), (quantities.get(String(item.product)) || 0) + qty);
    }

    const products = await Product.find({ _id: { $in: [...quantities.keys()] } });
    if (products.length !== quantities.size) {
      return res.status(400).json({ message: "A product in your cart is no longer available." });
    }
    const items = products.map((product) => ({
      product: product._id,
      name: product.name,
      image: product.image,
      price: product.price,
      qty: quantities.get(String(product._id)),
    }));
    const itemsPrice = items.reduce((sum, item) => sum + item.price * item.qty, 0);
    const shippingPrice = itemsPrice >= 75 ? 0 : 6;
    const order = await Order.create({
      user: req.user._id,
      items,
      shippingAddress: Object.fromEntries(addressFields.map((field) => [field, String(address[field]).trim()])),
      paymentMethod: "COD",
      itemsPrice,
      shippingPrice,
      totalPrice: itemsPrice + shippingPrice,
    });
    return res.status(201).json(order);
  } catch (error) {
    return next(error);
  }
});

router.get("/mine", requireUser, async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
    return res.json(orders);
  } catch (error) {
    return next(error);
  }
});

router.get("/", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const orders = await Order.find().populate("user", "name email").sort({ createdAt: -1 });
    return res.json(orders);
  } catch (error) {
    return next(error);
  }
});

router.patch("/:id/deliver", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found." });
    order.isDelivered = true;
    order.deliveredAt = new Date();
    await order.save();
    return res.json(order);
  } catch (error) {
    return next(error);
  }
});

export default router;
