const mongoose = require('mongoose');

const uploadedImageSchema = new mongoose.Schema({
  filename: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  mimeType: {
    type: String,
    required: true,
    default: 'image/png',
  },
  data: {
    type: Buffer,
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('UploadedImage', uploadedImageSchema);
