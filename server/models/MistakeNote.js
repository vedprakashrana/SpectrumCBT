const mongoose = require('mongoose');

const mistakeNoteSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Question',
      required: true,
    },
    testId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Test',
    },
    isBookmarked: {
      type: Boolean,
      default: false,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { timestamps: true }
);

mistakeNoteSchema.index({ studentId: 1, questionId: 1 }, { unique: true });

module.exports = mongoose.model('MistakeNote', mistakeNoteSchema);
