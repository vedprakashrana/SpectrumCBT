const mongoose = require('mongoose');

const noteItemSchema = new mongoose.Schema(
  {
    playlistId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'NotePlaylist',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    chapter: {
      type: String,
      required: true,
      trim: true,
    },
    tag: {
      type: String,
      enum: ['Short Notes', 'Chapter Notes', 'Formula Sheet'],
      default: 'Short Notes',
    },
    order: {
      type: Number,
      default: 0,
    },
    pageCount: {
      type: Number,
      required: true,
      min: 1,
    },
    pages: [
      {
        pageNo: { type: Number, required: true },
        cloudinaryPublicId: { type: String, required: true },
      },
    ],
    isPreview: {
      type: Boolean,
      default: false,
    },
    isPublished: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('NoteItem', noteItemSchema);
