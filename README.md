# Northstar Commerce

A full-stack storefront built from scratch with React, Vite, Express, and MongoDB. It includes a searchable product catalog, customer accounts, a persistent shopping bag, cash-on-delivery orders, reviews, and an administrator workspace.

## Live Demo

- **Storefront:** [https://northstar-commerce-lilac.vercel.app/](https://northstar-commerce-lilac.vercel.app/)

## Requirements

- Node.js 20 or newer
- MongoDB (local or hosted)

## Setup

1. Copy `.env.example` to `.env` and set `MONGO_URI` and a long random `JWT_SECRET`.
2. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` before seeding. `ADMIN_PASSWORD` must not be blank and must be at least 8 characters.
3. Install dependencies from the project root:

   ```sh
   npm install
   npm install --prefix frontend
   ```

4. Create the sample catalog and administrator account:

   ```sh
   npm run seed
   ```

5. Start the API and storefront together:

   ```sh
   npm run dev
   ```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`). The API is available at `http://localhost:5000/api`.

## Available scripts

- `npm run dev` — run the API and Vite development server
- `npm run server` — run the API with Node watch mode
- `npm run client` — run only the storefront
- `npm run build` — create the production storefront bundle in `frontend/dist`
- `npm run seed` — replace the sample catalog and create/update the configured admin

## Features

- Product search, category filters, sorting, featured products, ratings, and pagination
- Product detail modal with stock availability, customer reviews, and review submission
- Saved favorites/wishlist (synced to MongoDB when signed in, saved locally for guests)
- Customer registration, sign-in, account dropdown menu, and order history with shipping address
- Persistent stock-aware shopping bag and server-priced checkout with atomic stock updates
- Cash-on-delivery orders with shipping address and complimentary shipping over $75
- Admin-only product creation/editing/removal (with inline confirmation) and order delivery management
- MongoDB-backed API with request validation, password hashing, JWT authentication, auth rate limiting, and security headers

The sample admin account is created from the `.env` values. Public registration always creates a customer account. This starter uses cash on delivery and does not send email or collect card details; add a payment provider only after configuring its credentials and server-side verification.

## Troubleshooting

- **Vercel shows “Something went wrong”** — configure `MONGO_URI` and `JWT_SECRET` in the Vercel project under Settings → Environment Variables, redeploy, and ensure `MONGO_URI` is a reachable hosted MongoDB Atlas connection string.

- **`Seeding failed: Set ADMIN_EMAIL and ADMIN_PASSWORD`** — open `.env` and set both values. The admin password cannot be blank and must contain at least 8 characters.
- **`connect ECONNREFUSED 127.0.0.1:27017`** — the default `MONGO_URI` expects MongoDB to be running on your computer. Install/start MongoDB Community Server, or replace `MONGO_URI` with your MongoDB Atlas connection string. Atlas also requires a database user and an allowed network IP.
- **MongoDB is not installed yet** — the API still starts and the searchable sample catalog is available without a database. Registration, sign-in, checkout, and admin actions need MongoDB; install/start MongoDB Community Server or configure Atlas in `.env`.
- **Vite reports an `/api` proxy error** — the frontend is running but the backend did not start. Fix the first backend error (usually MongoDB connection or `.env` configuration), then restart `npm run dev`.
- **npm warns about the `esbuild` install script** — the storefront project already approves the version used by Vite. Run `npm install --prefix frontend` again from the project root.
