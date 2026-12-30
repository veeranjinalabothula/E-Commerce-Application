import { Router } from "express";
import mongoose from "mongoose";
import {
  createOrder as createLocalOrder,
  listAllOrders as listLocalAllOrders,
  listOrdersByUser as listLocalOrdersByUser,
  markOrderDelivered as markLocalOrderDelivered,
} from "../data/localStore.js";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import { requireAdmin, requireUser } from "../middleware/auth.js";
import { isMongoConnected } from "../middleware/database.js";

const router = Router();
const roundMoney = (value) => Math.round(value * 100) / 100;

async function restoreStock(decremented) {
  await Promise.allSettled(
    decremented.map(({ productId, qty }) =>
      Product.findByIdAndUpdate(productId, { $inc: { countInStock: qty } })
    )
  );
}

router.post("/", requireUser, async (req, res, next) => {
  const decremented = [];
  try {
    const incoming = Array.isArray(req.body?.items) ? req.body.items : [];
    const address = req.body?.shippingAddress || {};
    const addressFields = ["fullName", "line1", "city", "postalCode", "country"];
    if (!incoming.length || addressFields.some((field) => !String(address[field] || "").trim())) {
      return res.status(400).json({ message: "Add at least one item and complete all shipping address fields." });
    }

    const quantities = new Map();
    for (const item of incoming) {
      const productId = String(item?.product || "");
      const qty = Number(item?.qty);
      if (!mongoose.isValidObjectId(productId) || !Number.isInteger(qty) || qty < 1 || qty > 99) {
        return res.status(400).json({ message: "One or more cart items are invalid." });
      }
      const nextQty = (quantities.get(productId) || 0) + qty;
      if (nextQty > 99) {
        return res.status(400).json({ message: "Maximum quantity per item is 99." });
      }
      quantities.set(productId, nextQty);
    }

    const shippingAddress = Object.fromEntries(addressFields.map((field) => [field, String(address[field]).trim()]));

    if (!isMongoConnected()) {
      const result = await createLocalOrder({
        userId: req.user.id,
        quantities,
        shippingAddress,
      });
      if (result.errorStatus) {
        return res.status(result.errorStatus).json({ message: result.message });
      }
      return res.status(201).json(result.order);
    }

    const items = [];
    for (const [productId, qty] of quantities.entries()) {
      const updated = await Product.findOneAndUpdate(
        { _id: productId, countInStock: { $gte: qty } },
        { $inc: { countInStock: -qty } },
        { new: true }
      );
      if (!updated) {
        await restoreStock(decremented);
        const existing = await Product.findById(productId);
        if (!existing) {
          return res.status(400).json({ message: "A product in your cart is no longer available." });
        }
        return res.status(409).json({
          message: existing.countInStock > 0
            ? `Only ${existing.countInStock} left in stock for ${existing.name}.`
            : `${existing.name} is currently sold out.`,
        });
      }
      decremented.push({ productId, qty });
      items.push({
        product: updated._id,
        name: updated.name,
        image: updated.image,
        price: updated.price,
        qty,
      });
    }

    const itemsPrice = roundMoney(items.reduce((sum, item) => sum + item.price * item.qty, 0));
    const shippingPrice = itemsPrice >= 75 ? 0 : 6;
    const totalPrice = roundMoney(itemsPrice + shippingPrice);

    const order = await Order.create({
      user: req.user._id,
      items,
      shippingAddress,
      paymentMethod: "COD",
      itemsPrice,
      shippingPrice,
      totalPrice,
    });
    return res.status(201).json(order);
  } catch (error) {
    if (decremented.length) {
      await restoreStock(decremented);
    }
    return next(error);
  }
});

router.get("/mine", requireUser, async (req, res, next) => {
  try {
    const orders = isMongoConnected()
      ? await Order.find({ user: req.user._id }).sort({ createdAt: -1 })
      : await listLocalOrdersByUser(req.user.id);
    return res.json(orders);
  } catch (error) {
    return next(error);
  }
});

router.get("/", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const orders = isMongoConnected()
      ? await Order.find().populate("user", "name email").sort({ createdAt: -1 })
      : await listLocalAllOrders();
    return res.json(orders);
  } catch (error) {
    return next(error);
  }
});

router.patch("/:id/deliver", requireUser, requireAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Order not found." });
    }
    if (!isMongoConnected()) {
      const order = await markLocalOrderDelivered(req.params.id);
      if (!order) return res.status(404).json({ message: "Order not found." });
      return res.json(order);
    }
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
