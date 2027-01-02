const mongoose = require('mongoose');

const pricingAuditLogSchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    oldPriceInr: {
      type: Number,
      required: true,
    },
    newPriceInr: {
      type: Number,
      required: true,
    },
    oldCompareAtPriceInr: {
      type: Number,
      default: null,
    },
    newCompareAtPriceInr: {
      type: Number,
      default: null,
    },
    offerLabel: {
      type: String,
      default: '',
      trim: true,
    },
    offerEndsAt: {
      type: Date,
      default: null,
    },
    reason: {
      type: String,
      default: '',
      trim: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PricingAuditLog', pricingAuditLogSchema);
