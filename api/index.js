import app, { initializeDatabase } from "../backend/server.js";

export default async function handler(req, res) {
  if (process.env.MONGO_URI) {
    try {
      await initializeDatabase();
    } catch (error) {
      console.error(`MongoDB unavailable: ${error.message}`);
    }
  }
  return app(req, res);
}
