const mongoose = require('mongoose');

const testSeriesSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    exam: {
      type: String,
      enum: ['JEE_MAIN', 'JEE_ADVANCED', 'NEET'],
      required: true,
      index: true,
    },
    seriesType: {
      type: String,
      enum: ['FULL_LENGTH', 'PYQ', 'CUSTOM'],
      default: 'FULL_LENGTH',
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    testIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Test',
      },
    ],
    isPublished: {
      type: Boolean,
      default: true,
      index: true,
    },
    accessType: {
      type: String,
      enum: ['FREE', 'PAID'],
      default: 'FREE',
    },
    price: {
      type: Number,
      default: 0,
      min: 0,
    },
    originalPrice: {
      type: Number,
      default: 0,
      min: 0,
    },
    thumbnailUrl: {
      type: String,
      trim: true,
      default: '',
    },
    enrolledUsers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    isAutoDefault: {
      type: Boolean,
      default: false,
    },
    autoKey: {
      type: String,
      trim: true,
      index: true,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('TestSeries', testSeriesSchema);
