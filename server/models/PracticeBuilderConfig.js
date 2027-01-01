const mongoose = require('mongoose');

const practiceBuilderConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'default',
    },
    priceInr: {
      type: Number,
      required: true,
      default: 99,
      min: 1,
    },
    dailyTestLimit: {
      type: Number,
      required: true,
      default: 10,
      min: 1,
      max: 50,
    },
    isEnabled: {
      type: Boolean,
      default: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PracticeBuilderConfig', practiceBuilderConfigSchema);
