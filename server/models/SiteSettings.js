const mongoose = require('mongoose');

const siteSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'payment_config',
    },
    upiId: {
      type: String,
      trim: true,
      default: '',
    },
    upiName: {
      type: String,
      trim: true,
      default: 'Spectrum Career Institute, Giridih',
    },
    upiQrUrl: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SiteSettings', siteSettingsSchema);
