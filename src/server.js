const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const dotenv = require("dotenv");
const path = require("path");

// Load env variables
dotenv.config();

// Import routes
const authRoutes = require("./routes/auth");
const uploadRoutes = require("./routes/upload");
const reconciliationRoutes = require("./routes/reconciliation");
const auditRoutes = require("./routes/audit");
const adminRoutes = require("./routes/admin");

const app = express();

/* -------------------- Security -------------------- */
app.use(helmet());
app.use(cors());

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: "Too many requests from this IP, please try again later."
});
app.use(limiter);

/* -------------------- Body Parsers -------------------- */
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

/* -------------------- Static Files -------------------- */
app.use("/uploads", express.static(path.join(__dirname, "../uploads")));

/* -------------------- MongoDB (Vercel-safe) -------------------- */
let isConnected = false;

async function connectToMongo() {
  if (isConnected) return;

  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("✅ Connected to MongoDB Atlas");
    isConnected = true;
  } catch (error) {
    console.error("❌ MongoDB connection failed:", error);
    throw error;
  }
}

// Ensure DB is connected for every request
app.use(async (req, res, next) => {
  try {
    if (!isConnected) {
      await connectToMongo();
    }
    next();
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "Database connection failed"
    });
  }
});

/* -------------------- API Routes -------------------- */
app.use("/api/auth", authRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/reconciliation", reconciliationRoutes);
app.use("/api/audit", auditRoutes);
app.use("/api/admin", adminRoutes);

/* -------------------- Root Route (Vercel Fix) -------------------- */
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Reconciliation Backend API is live 🚀",
    version: "1.0.0",
    endpoints: {
      auth: "/api/auth",
      uploads: "/api/uploads",
      reconciliation: "/api/reconciliation",
      audit: "/api/audit",
      admin: "/api/admin"
    }
  });
});

/* -------------------- Error Handler -------------------- */
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    message: "Something went wrong!",
    error: process.env.NODE_ENV === "production" ? {} : err.message
  });
});

/* -------------------- 404 Handler -------------------- */
app.use("*", (req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found"
  });
});

module.exports = app;
