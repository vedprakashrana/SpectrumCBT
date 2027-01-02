const mongoose = require('mongoose');

const paymentOrderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    seriesId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TestSeries',
      required: false,
      default: null,
      index: true,
    },
    notePlaylistId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'NotePlaylist',
      required: false,
      default: null,
      index: true,
    },
    purchaseType: {
      type: String,
      enum: ['TEST_SERIES', 'NOTES_PLAYLIST', 'PRACTICE_BUILDER'],
      default: 'TEST_SERIES',
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    amountPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    appliedOfferLabel: {
      type: String,
      trim: true,
      default: '',
    },
    compareAtPriceInr: {
      type: Number,
      default: null,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    method: {
      type: String,
      enum: ['UPI_MANUAL', 'RAZORPAY', 'ADMIN_GRANT'],
      required: true,
    },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'PAID', 'FAILED', 'CANCELLED'],
      default: 'PENDING',
      index: true,
    },
    utrOrTxnId: {
      type: String,
      trim: true,
      default: '',
    },
    proofUrl: {
      type: String,
      trim: true,
      default: '',
    },
    razorpayOrderId: {
      type: String,
      trim: true,
      default: '',
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
      default: '',
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PaymentOrder', paymentOrderSchema);
