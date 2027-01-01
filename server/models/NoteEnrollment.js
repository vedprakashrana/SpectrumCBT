const mongoose = require('mongoose');

const noteEnrollmentSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    playlistId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'NotePlaylist',
      required: true,
      index: true,
    },
    paymentOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentOrder',
      default: null,
    },
    status: {
      type: String,
      enum: ['enrolled', 'pending_verification', 'cancelled', 'failed'],
      default: 'enrolled',
    },
    enrolledAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

noteEnrollmentSchema.index({ studentId: 1, playlistId: 1 }, { unique: true });

module.exports = mongoose.model('NoteEnrollment', noteEnrollmentSchema);
