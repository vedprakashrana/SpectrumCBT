const mongoose = require('mongoose');

const answerSchema = new mongoose.Schema(
  {
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Question',
      required: true,
    },
    response: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    status: {
      type: String,
      enum: [
        'not_visited',
        'not_answered',
        'answered',
        'marked_for_review',
        'answered_and_marked',
      ],
      default: 'not_visited',
    },
    timeSpentSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: false }
);

const testAttemptSchema = new mongoose.Schema(
  {
    testId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Test',
      required: true,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['in_progress', 'submitted'],
      default: 'in_progress',
    },
    answers: {
      type: [answerSchema],
      default: [],
    },
    score: {
      type: Number,
      default: 0,
    },
    accuracy: {
      type: Number,
      default: 0,
    },
    subjectBreakdown: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    tabSwitchWarnings: {
      type: Number,
      default: 0,
      min: 0,
    },
    tabSwitchCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    autoSubmitted: {
      type: Boolean,
      default: false,
    },
    submissionReason: {
      type: String,
      enum: ['MANUAL', 'TIME_UP', 'TAB_SWITCH_VIOLATION'],
      default: 'MANUAL',
    },
    attemptNumber: {
      type: Number,
      default: 1,
      min: 1,
    },
    isOfficialAttempt: {
      type: Boolean,
      default: true,
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    submittedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('TestAttempt', testAttemptSchema);
