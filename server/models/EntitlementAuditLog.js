const mongoose = require('mongoose');

const entitlementAuditLogSchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    targetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    action: {
      type: String,
      enum: ['grant', 'revoke'],
      required: true,
    },
    reason: {
      type: String,
      default: '',
      trim: true,
    },
    capabilities: {
      customPractice: { type: Boolean, default: false },
      paidNotes: { type: Boolean, default: false },
      paidTestSeries: { type: Boolean, default: false },
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('EntitlementAuditLog', entitlementAuditLogSchema);
