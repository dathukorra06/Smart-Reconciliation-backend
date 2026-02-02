const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');
const path = require('path');

// Load environment variables
dotenv.config();

// Import routes
const authRoutes = require('./routes/auth');
const uploadRoutes = require('./routes/upload');
const reconciliationRoutes = require('./routes/reconciliation');
const auditRoutes = require('./routes/audit');
const adminRoutes = require('./routes/admin');

const app = express();

// Security middleware
app.use(helmet());
app.use(cors());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.'
});
app.use(limiter);

// Body parser middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Serve static files
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/reconciliation', reconciliationRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/admin', adminRoutes);

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    message: 'Something went wrong!',
    error: process.env.NODE_ENV === 'production' ? {} : err.message
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found'
  });
});

const PORT = process.env.PORT || 5000;

// Connect to MongoDB and start server
//const startServer = async () => {
//try {
// Connect to MongoDB Atlas
// await mongoose.connect(process.env.MONGODB_URI, {
// useNewUrlParser: true,
//useUnifiedTopology: true,
//});

//console.log('Connected to MongoDB Atlas successfully');

// app.listen(PORT, () => {
// console.log(`Server running on port ${PORT}`);
//console.log('Connected to MongoDB Atlas database');
//});
//} catch (error) {
//console.error('Error connecting to MongoDB Atlas:', error);
//process.exit(1);
//}
//};

//startServer();

let isConnected = false;
async function connectToMongo() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB Atlas successfully');
    isConnected = true;
  } catch (error) {
    console.error('Error connecting to MongoDB Atlas:', error);
    process.exit(1);
  }
}

app.use((req, res, next) => {
  if (!isConnected) {
    connectToMongo();
  } s
  next();
});

// Force restart
module.exports = app;