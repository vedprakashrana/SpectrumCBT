const mongoose = require('mongoose');

const studentEntitlementSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    customPractice: {
      type: Boolean,
      default: false,
    },
    paidNotes: {
      type: Boolean,
      default: false,
    },
    paidNotePlaylistIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'NotePlaylist',
      },
    ],
    paidTestSeries: {
      type: Boolean,
      default: false,
    },
    paidTestSeriesIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'TestSeries',
      },
    ],
    expiresAt: {
      type: Date,
      default: null,
    },
    source: {
      type: String,
      enum: ['admin_grant', 'razorpay'],
      default: 'admin_grant',
    },
    status: {
      type: String,
      enum: ['active', 'revoked'],
      default: 'active',
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    grantedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    grantedAt: {
      type: Date,
      default: Date.now,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('StudentEntitlement', studentEntitlementSchema);
