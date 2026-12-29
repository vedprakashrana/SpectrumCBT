const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema(
  {
    exam: {
      type: String,
      enum: ['JEE_MAIN', 'JEE_ADVANCED', 'NEET'],
      required: true,
      index: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    chapter: {
      type: String,
      required: true,
      trim: true,
    },
    conceptTag: {
      type: String,
      trim: true,
      default: '',
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium',
      index: true,
    },
    questionType: {
      type: String,
      enum: ['MCQ_SINGLE', 'MCQ_MULTI', 'MultiCorrect', 'NUMERICAL'],
      required: true,
    },
    questionText: {
      type: String,
      required: true,
    },
    questionTextHi: {
      type: String,
      default: '',
    },
    questionImageUrl: {
      type: String,
      default: '',
    },
    options: {
      type: [String],
      default: [],
    },
    optionImages: {
      type: [String],
      default: ['', '', '', ''],
    },
    optionsHi: {
      type: [String],
      default: [],
    },
    correctAnswer: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    solution: {
      type: String,
      default: '',
    },
    solutionImageUrl: {
      type: String,
      default: '',
    },
    solutionHi: {
      type: String,
      default: '',
    },
    section: {
      type: String,
      trim: true,
      default: '',
    },
    sectionName: {
      type: String,
      trim: true,
      default: '',
    },
    marks: {
      type: Number,
      default: 4,
    },
    negativeMarks: {
      type: Number,
      default: 1,
    },
    partialMarking: {
      type: Boolean,
      default: function () {
        return ['MultiCorrect', 'MCQ_MULTI'].includes(this.questionType);
      },
    },
    partialMarkingRule: {
      type: String,
      trim: true,
      default: '',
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
    isAiGenerated: {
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

module.exports = mongoose.model('Question', questionSchema);
