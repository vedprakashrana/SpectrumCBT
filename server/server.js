require('dotenv').config();
const fs = require('fs');
const express = require('express');
const path = require('path');
const cors = require('cors');
const connectDB = require('./config/db');
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const studentRoutes = require('./routes/student');
const paymentRoutes = require('./routes/payments');
const noteRoutes = require('./routes/notes');
const practiceRoutes = require('./routes/practice');
const UploadedImage = require('./models/UploadedImage');
const { protect, authorizeRoles } = require('./middleware/auth');
const { warnIfCloudinaryMissing } = require('./utils/cloudinary');
const { warnIfRazorpayMisconfigured } = require('./utils/razorpayConfig');

warnIfCloudinaryMissing();
warnIfRazorpayMisconfigured();

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
);
// Raw body webhook route MUST be mounted before express.json() for accurate HMAC verification
app.post(
  '/api/payments/webhook',
  express.raw({ type: 'application/json' }),
  paymentRoutes.handleWebhook
);
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/uploads/questions/:filename', async (req, res) => {
  try {
    const img = await UploadedImage.findOne({ filename: req.params.filename });
    if (!img) {
      return res.status(404).json({ message: 'Image not found' });
    }
    res.set('Content-Type', img.mimeType || 'image/png');
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    return res.send(img.data);
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load image' });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'nta-prep-api', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/notes', noteRoutes);
app.use('/api/practice', practiceRoutes);

app.get('/api/admin/ping', protect, authorizeRoles('admin'), (req, res) => {
  res.json({ message: 'Admin access verified', user: req.user });
});

app.get('/api/student/ping', protect, authorizeRoles('student', 'admin'), (req, res) => {
  res.json({ message: 'Student access verified', user: req.user });
});

app.use(
  '/.well-known',
  express.static(path.join(__dirname, '../client/dist/.well-known'), { dotfiles: 'allow' })
);

const clientDistPath = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(path.join(clientDistPath, 'index.html'))) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (
      req.path.startsWith('/api') ||
      req.path.startsWith('/uploads') ||
      req.path.startsWith('/.well-known')
    ) {
      return next();
    }
    return res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || 'Internal server error' });
});

const PORT = process.env.PORT || 5000;

if (require.main === module) {
  connectDB()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to connect to MongoDB:', err.message);
      process.exit(1);
    });
}

module.exports = app;
