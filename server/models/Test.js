const mongoose = require('mongoose');

const testSchema = new mongoose.Schema(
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
    testType: {
      type: String,
      enum: ['FULL_MOCK', 'PART_TEST', 'CHAPTER_TEST', 'PYQ'],
      default: 'FULL_MOCK',
    },
    category: {
      type: String,
      trim: true,
      default: '',
    },
    isPYQ: {
      type: Boolean,
      default: false,
      index: true,
    },
    source: {
      type: String,
      trim: true,
      default: '',
    },
    year: {
      type: Number,
    },
    shift: {
      type: String,
      trim: true,
      default: '',
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: 1,
    },
    totalMarks: {
      type: Number,
      required: true,
      min: 1,
    },
    questions: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Question',
      },
    ],
    status: {
      type: String,
      enum: ['draft', 'published', 'archived'],
      default: 'draft',
      index: true,
    },
    startTime: {
      type: Date,
    },
    endTime: {
      type: Date,
    },
    showResultImmediately: {
      type: Boolean,
      default: true,
    },
    isCustomPractice: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Test', testSchema);
