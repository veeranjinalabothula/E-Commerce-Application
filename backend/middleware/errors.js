export function notFound(req, res) {
  res.status(404).json({ message: `No route found for ${req.method} ${req.originalUrl}` });
}

export function handleError(error, req, res, next) {
  if (res.headersSent) return next(error);

  if (error.name === "ValidationError") {
    return res.status(400).json({ message: error.message });
  }
  if (error.name === "CastError") {
    return res.status(404).json({ message: "The requested record was not found." });
  }
  if (error.code === 11000) {
    const message = error.keyPattern?.email
      ? "An account with that email already exists."
      : "A record with that unique value already exists.";
    return res.status(409).json({ message });
  }

  console.error(error);
  return res.status(500).json({
    message: process.env.NODE_ENV === "production" ? "An unexpected server error occurred." : error.message,
  });
}
