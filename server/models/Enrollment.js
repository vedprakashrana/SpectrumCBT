const mongoose = require('mongoose');

const enrollmentSchema = new mongoose.Schema(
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
      required: true,
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ['FREE', 'PAID', 'ADMIN_GRANTED'],
      default: 'FREE',
    },
    enrolledAt: {
      type: Date,
      default: Date.now,
    },
    accessGrantedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

enrollmentSchema.index({ userId: 1, seriesId: 1 }, { unique: true });

module.exports = mongoose.model('Enrollment', enrollmentSchema);
