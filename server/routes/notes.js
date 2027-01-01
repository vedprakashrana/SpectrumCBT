const express = require('express');
const multer = require('multer');
const { PDFParse } = require('pdf-parse');
const NotePlaylist = require('../models/NotePlaylist');
const NoteItem = require('../models/NoteItem');
const NoteEnrollment = require('../models/NoteEnrollment');
const PaymentOrder = require('../models/PaymentOrder');
const { protect, authorizeRoles } = require('../middleware/auth');
const {
  resolveUserEntitlements,
  canAccessPaidNotePlaylist,
} = require('../utils/entitlements');
const {
  CLOUDINARY_FOLDERS,
  uploadNotePdfToCloudinary,
  getSignedNotePageUrl,
  deleteNoteAssetFromCloudinary,
} = require('../utils/cloudinary');

const router = express.Router();

const uploadPdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB max
  fileFilter: (_req, file, cb) => {
    const isPdf =
      file.mimetype === 'application/pdf' ||
      String(file.originalname || '').toLowerCase().endsWith('.pdf');
    if (isPdf) cb(null, true);
    else cb(new Error('Only PDF files (max 25 MB) are allowed'));
  },
});

router.use(protect);

// ---------------------------------------------------------------------------
// Student & Authenticated Viewing Routes
// ---------------------------------------------------------------------------

/**
 * GET /api/notes/playlists
 * Lists published NotePlaylists with chapter counts and student enrollment status.
 */
router.get('/playlists', authorizeRoles('student', 'admin'), async (req, res) => {
  try {
    const [playlists, noteCounts, enrollments, paymentOrders, entitlements] = await Promise.all([
      NotePlaylist.find({ isPublished: true }).sort({ order: 1, createdAt: -1 }).lean(),
      NoteItem.aggregate([
        { $match: { isPublished: true } },
        {
          $group: {
            _id: '$playlistId',
            noteCount: { $sum: 1 },
            totalPages: { $sum: '$pageCount' },
          },
        },
      ]),
      NoteEnrollment.find({ studentId: req.user._id }).lean(),
      PaymentOrder.find({
        userId: req.user._id,
        notePlaylistId: { $ne: null },
      })
        .sort({ createdAt: -1 })
        .lean(),
      resolveUserEntitlements(req.user),
    ]);

    const countMap = new Map(noteCounts.map((c) => [String(c._id), c]));
    const enrollMap = new Map(enrollments.map((e) => [String(e.playlistId), e]));
    const latestOrderMap = new Map();
    for (const po of paymentOrders) {
      const pid = String(po.notePlaylistId);
      if (!latestOrderMap.has(pid)) latestOrderMap.set(pid, po);
    }

    const enriched = playlists.map((pl) => {
      const counts = countMap.get(String(pl._id)) || { noteCount: 0, totalPages: 0 };
      const enroll = enrollMap.get(String(pl._id));
      const latestOrder = latestOrderMap.get(String(pl._id));
      const isEnrolled =
        req.user.role === 'admin' ||
        enroll?.status === 'enrolled' ||
        (pl.accessType === 'paid' && canAccessPaidNotePlaylist(entitlements, pl._id));

      let enrollmentStatus = 'none';
      if (isEnrolled) enrollmentStatus = 'enrolled';
      else if (enroll?.status === 'pending_verification') enrollmentStatus = 'pending_verification';
      else if (latestOrder?.status === 'FAILED') enrollmentStatus = 'failed';
      else if (latestOrder?.status === 'CANCELLED') enrollmentStatus = 'cancelled';

      return {
        ...pl,
        noteCount: counts.noteCount,
        totalPages: counts.totalPages,
        isEnrolled,
        enrollmentStatus,
      };
    });

    return res.json({ playlists: enriched });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load notes playlists', error: err.message });
  }
});

/**
 * GET /api/notes/playlists/:playlistId
 * Returns playlist details + published chapters (without exposing Cloudinary public IDs).
 */
router.get('/playlists/:playlistId', authorizeRoles('student', 'admin'), async (req, res) => {
  try {
    const playlist = await NotePlaylist.findOne({
      _id: req.params.playlistId,
      ...(req.user.role === 'admin' ? {} : { isPublished: true }),
    }).lean();

    if (!playlist) {
      return res.status(404).json({ message: 'Notes playlist not found' });
    }

    const [notes, enroll, entitlements] = await Promise.all([
      NoteItem.find({
        playlistId: playlist._id,
        ...(req.user.role === 'admin' ? {} : { isPublished: true }),
      })
        .select('_id title chapter tag order pageCount isPreview isPublished')
        .sort({ order: 1, createdAt: 1 })
        .lean(),
      NoteEnrollment.findOne({
        studentId: req.user._id,
        playlistId: playlist._id,
      }).lean(),
      resolveUserEntitlements(req.user),
    ]);

    const isEnrolled =
      req.user.role === 'admin' ||
      playlist.accessType === 'free' ||
      enroll?.status === 'enrolled' ||
      canAccessPaidNotePlaylist(entitlements, playlist._id);

    return res.json({
      playlist: {
        ...playlist,
        isEnrolled,
        enrollmentStatus: isEnrolled
          ? 'enrolled'
          : enroll?.status || 'none',
      },
      notes,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load playlist chapters', error: err.message });
  }
});

/**
 * POST /api/notes/playlists/:playlistId/enroll
 * One-click enrollment for FREE NotePlaylists.
 */
router.post('/playlists/:playlistId/enroll', authorizeRoles('student', 'admin'), async (req, res) => {
  try {
    const playlist = await NotePlaylist.findOne({
      _id: req.params.playlistId,
      isPublished: true,
    });
    if (!playlist) {
      return res.status(404).json({ message: 'Notes playlist not found' });
    }
    if (playlist.accessType === 'paid' && req.user.role !== 'admin') {
      return res.status(402).json({
        message: 'This is a paid Notes playlist. Please complete payment to unlock.',
        requiresPayment: true,
        price: playlist.price || 0,
      });
    }

    await NoteEnrollment.findOneAndUpdate(
      { studentId: req.user._id, playlistId: playlist._id },
      {
        $set: {
          status: 'enrolled',
          enrolledAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );

    return res.status(201).json({ enrolled: true, playlistId: playlist._id });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to enroll in notes playlist', error: err.message });
  }
});

/**
 * GET /api/notes/:noteId/pages/:pageNo
 * Authenticated page-serving endpoint: verifies JWT + enrollment/free/preview access
 * and streams a single rendered PNG page (never exposes raw PDF URLs).
 */
router.get('/:noteId/pages/:pageNo', authorizeRoles('student', 'admin'), async (req, res) => {
  try {
    const pageNo = Number(req.params.pageNo);
    if (!Number.isInteger(pageNo) || pageNo < 1) {
      return res.status(400).json({ message: 'Invalid page number' });
    }

    const note = await NoteItem.findById(req.params.noteId).lean();
    if (!note || (!note.isPublished && req.user.role !== 'admin')) {
      return res.status(404).json({ message: 'Note chapter not found' });
    }
    if (pageNo > note.pageCount) {
      return res.status(404).json({ message: 'Page not found' });
    }

    const playlist = await NotePlaylist.findById(note.playlistId).lean();
    if (!playlist || (!playlist.isPublished && req.user.role !== 'admin')) {
      return res.status(404).json({ message: 'Notes playlist not found' });
    }

    if (req.user.role !== 'admin' && playlist.accessType === 'paid') {
      const [enroll, entitlements] = await Promise.all([
        NoteEnrollment.findOne({
          studentId: req.user._id,
          playlistId: playlist._id,
          status: 'enrolled',
        }).lean(),
        resolveUserEntitlements(req.user),
      ]);

      const allowPreview = Boolean(note.isPreview);
      const hasCapability = canAccessPaidNotePlaylist(entitlements, playlist._id);
      if (!enroll && !hasCapability && !allowPreview) {
        return res.status(403).json({
          message: 'Payment required to read this paid notes playlist.',
          requiresPayment: true,
        });
      }
    }

    const pageEntry = (note.pages || []).find((p) => p.pageNo === pageNo) || note.pages?.[0];
    if (!pageEntry?.cloudinaryPublicId) {
      return res.status(404).json({ message: 'Page asset not found' });
    }

    const signedUrl = getSignedNotePageUrl(pageEntry.cloudinaryPublicId, pageNo);
    const upstream = await fetch(signedUrl);
    if (!upstream.ok) {
      return res.status(502).json({ message: 'Failed to render note page from storage' });
    }

    const arrBuf = await upstream.arrayBuffer();
    res.set('Content-Type', 'image/png');
    res.set('Content-Disposition', 'inline');
    res.set('Cache-Control', 'private, no-store, max-age=0');
    res.set('X-Content-Type-Options', 'nosniff');
    return res.send(Buffer.from(arrBuf));
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load note page', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Admin Notes Management Routes
// ---------------------------------------------------------------------------

router.get('/admin/playlists', authorizeRoles('admin'), async (_req, res) => {
  try {
    const [playlists, notes] = await Promise.all([
      NotePlaylist.find().sort({ order: 1, createdAt: -1 }).lean(),
      NoteItem.find()
        .select('_id playlistId title chapter tag order pageCount isPreview isPublished createdAt')
        .sort({ order: 1, createdAt: 1 })
        .lean(),
    ]);

    const notesByPlaylist = new Map();
    for (const n of notes) {
      const pid = String(n.playlistId);
      if (!notesByPlaylist.has(pid)) notesByPlaylist.set(pid, []);
      notesByPlaylist.get(pid).push(n);
    }

    const result = playlists.map((pl) => ({
      ...pl,
      notes: notesByPlaylist.get(String(pl._id)) || [],
    }));

    return res.json({ playlists: result });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load admin note playlists', error: err.message });
  }
});

router.post('/admin/playlists', authorizeRoles('admin'), async (req, res) => {
  try {
    const {
      title,
      exam,
      subject,
      description,
      coverImage,
      accessType,
      price,
      isPublished,
      order,
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Playlist title is required' });
    }
    if (!['JEE Main', 'JEE Advanced', 'NEET'].includes(exam)) {
      return res.status(400).json({ message: 'Valid exam is required (JEE Main, JEE Advanced, or NEET)' });
    }
    if (!subject || !String(subject).trim()) {
      return res.status(400).json({ message: 'Subject is required' });
    }
    if (coverImage && String(coverImage).trim().startsWith('data:')) {
      return res.status(400).json({ message: 'Base64 cover images are not allowed. Upload to Cloudinary.' });
    }

    const normalizedAccess = accessType === 'paid' ? 'paid' : 'free';
    const created = await NotePlaylist.create({
      title: String(title).trim(),
      exam,
      subject: String(subject).trim(),
      description: String(description || '').trim(),
      coverImage: String(coverImage || '').trim(),
      accessType: normalizedAccess,
      price: normalizedAccess === 'paid' ? Math.max(0, Number(price) || 0) : 0,
      isPublished: isPublished !== undefined ? Boolean(isPublished) : true,
      order: Number(order) || 0,
      createdBy: req.user._id,
    });

    return res.status(201).json({ playlist: { ...created.toObject(), notes: [] } });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to create note playlist', error: err.message });
  }
});

router.put('/admin/playlists/:playlistId', authorizeRoles('admin'), async (req, res) => {
  try {
    const {
      title,
      exam,
      subject,
      description,
      coverImage,
      accessType,
      price,
      isPublished,
      order,
    } = req.body;

    if (coverImage && String(coverImage).trim().startsWith('data:')) {
      return res.status(400).json({ message: 'Base64 cover images are not allowed. Upload to Cloudinary.' });
    }

    const updates = {};
    if (title !== undefined) updates.title = String(title).trim();
    if (['JEE Main', 'JEE Advanced', 'NEET'].includes(exam)) updates.exam = exam;
    if (subject !== undefined) updates.subject = String(subject).trim();
    if (description !== undefined) updates.description = String(description).trim();
    if (coverImage !== undefined) updates.coverImage = String(coverImage || '').trim();
    if (accessType === 'free' || accessType === 'paid') {
      updates.accessType = accessType;
      if (accessType === 'free') updates.price = 0;
    }
    if (price !== undefined && updates.accessType !== 'free') {
      updates.price = Math.max(0, Number(price) || 0);
    }
    if (isPublished !== undefined) updates.isPublished = Boolean(isPublished);
    if (order !== undefined) updates.order = Number(order) || 0;

    const updated = await NotePlaylist.findByIdAndUpdate(
      req.params.playlistId,
      { $set: updates },
      { new: true }
    ).lean();

    if (!updated) {
      return res.status(404).json({ message: 'Note playlist not found' });
    }

    const notes = await NoteItem.find({ playlistId: updated._id })
      .select('_id playlistId title chapter tag order pageCount isPreview isPublished createdAt')
      .sort({ order: 1, createdAt: 1 })
      .lean();

    return res.json({ playlist: { ...updated, notes } });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to update note playlist', error: err.message });
  }
});

router.delete('/admin/playlists/:playlistId', authorizeRoles('admin'), async (req, res) => {
  try {
    const deleted = await NotePlaylist.findByIdAndDelete(req.params.playlistId);
    if (!deleted) {
      return res.status(404).json({ message: 'Note playlist not found' });
    }

    const items = await NoteItem.find({ playlistId: deleted._id }).lean();
    for (const item of items) {
      const publicId = item.pages?.[0]?.cloudinaryPublicId;
      if (publicId) await deleteNoteAssetFromCloudinary(publicId);
    }

    await Promise.all([
      NoteItem.deleteMany({ playlistId: deleted._id }),
      NoteEnrollment.deleteMany({ playlistId: deleted._id }),
    ]);

    return res.json({ message: 'Note playlist deleted', deletedId: deleted._id });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to delete note playlist', error: err.message });
  }
});

/**
 * POST /api/notes/admin/playlists/:playlistId/notes
 * Multipart PDF upload: validates PDF (rejects corrupted/password-protected PDFs),
 * uploads privately (type: 'authenticated') to Cloudinary, and stores pageNo + cloudinaryPublicId.
 */
router.post(
  '/admin/playlists/:playlistId/notes',
  authorizeRoles('admin'),
  uploadPdf.single('pdf'),
  async (req, res) => {
    try {
      const playlist = await NotePlaylist.findById(req.params.playlistId);
      if (!playlist) {
        return res.status(404).json({ message: 'Note playlist not found' });
      }
      if (!req.file || !req.file.buffer || req.file.buffer.length === 0) {
        return res.status(400).json({ message: 'Please attach a PDF file' });
      }

      const header = req.file.buffer.subarray(0, 5).toString('utf8');
      if (header !== '%PDF-') {
        return res.status(400).json({ message: 'Invalid or corrupted PDF file' });
      }

      // Validate PDF readability and reject password-protected/corrupted PDFs before upload
      const parser = new PDFParse({ data: req.file.buffer });
      try {
        await parser.getInfo();
      } catch (pdfErr) {
        const msg = String(pdfErr?.message || '').toLowerCase();
        if (msg.includes('password') || msg.includes('encrypted')) {
          return res.status(400).json({
            message: 'Password-protected PDFs are not supported. Please remove the password and retry.',
          });
        }
        return res.status(400).json({
          message: `Corrupted or unreadable PDF: ${pdfErr?.message || 'parse failed'}`,
        });
      } finally {
        await parser.destroy().catch(() => {});
      }

      const { title, chapter, tag, isPreview, isPublished } = req.body;
      if (!title || !String(title).trim()) {
        return res.status(400).json({ message: 'Note title is required' });
      }
      if (!chapter || !String(chapter).trim()) {
        return res.status(400).json({ message: 'Chapter name is required' });
      }

      const validTag = ['Short Notes', 'Chapter Notes', 'Formula Sheet'].includes(tag)
        ? tag
        : 'Short Notes';

      const uploaded = await uploadNotePdfToCloudinary(
        req.file.buffer,
        CLOUDINARY_FOLDERS.NOTES
      );

      const existingCount = await NoteItem.countDocuments({ playlistId: playlist._id });
      const pages = Array.from({ length: uploaded.pageCount }, (_, i) => ({
        pageNo: i + 1,
        cloudinaryPublicId: uploaded.public_id,
      }));

      const note = await NoteItem.create({
        playlistId: playlist._id,
        title: String(title).trim(),
        chapter: String(chapter).trim(),
        tag: validTag,
        order: existingCount,
        pageCount: uploaded.pageCount,
        pages,
        isPreview: isPreview === true || isPreview === 'true',
        isPublished: isPublished === undefined ? true : isPublished === true || isPublished === 'true',
        createdBy: req.user._id,
      });

      return res.status(201).json({
        note: {
          _id: note._id,
          playlistId: note.playlistId,
          title: note.title,
          chapter: note.chapter,
          tag: note.tag,
          order: note.order,
          pageCount: note.pageCount,
          isPreview: note.isPreview,
          isPublished: note.isPublished,
          createdAt: note.createdAt,
        },
      });
    } catch (err) {
      return res.status(err.status || 500).json({
        message: err.message || 'Failed to upload PDF notes',
      });
    }
  }
);

router.put('/admin/notes/:noteId', authorizeRoles('admin'), async (req, res) => {
  try {
    const { title, chapter, tag, order, isPreview, isPublished } = req.body;
    const updates = {};
    if (title !== undefined) updates.title = String(title).trim();
    if (chapter !== undefined) updates.chapter = String(chapter).trim();
    if (['Short Notes', 'Chapter Notes', 'Formula Sheet'].includes(tag)) updates.tag = tag;
    if (order !== undefined) updates.order = Number(order) || 0;
    if (isPreview !== undefined) updates.isPreview = Boolean(isPreview);
    if (isPublished !== undefined) updates.isPublished = Boolean(isPublished);

    const updated = await NoteItem.findByIdAndUpdate(
      req.params.noteId,
      { $set: updates },
      { new: true }
    )
      .select('_id playlistId title chapter tag order pageCount isPreview isPublished createdAt')
      .lean();

    if (!updated) {
      return res.status(404).json({ message: 'Note item not found' });
    }
    return res.json({ note: updated });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to update note', error: err.message });
  }
});

router.put('/admin/playlists/:playlistId/reorder', authorizeRoles('admin'), async (req, res) => {
  try {
    const { noteIds } = req.body;
    if (!Array.isArray(noteIds)) {
      return res.status(400).json({ message: 'noteIds array is required' });
    }

    await Promise.all(
      noteIds.map((id, idx) =>
        NoteItem.updateOne(
          { _id: id, playlistId: req.params.playlistId },
          { $set: { order: idx } }
        )
      )
    );

    const notes = await NoteItem.find({ playlistId: req.params.playlistId })
      .select('_id playlistId title chapter tag order pageCount isPreview isPublished createdAt')
      .sort({ order: 1, createdAt: 1 })
      .lean();

    return res.json({ notes });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to reorder notes', error: err.message });
  }
});

router.delete('/admin/notes/:noteId', authorizeRoles('admin'), async (req, res) => {
  try {
    const deleted = await NoteItem.findByIdAndDelete(req.params.noteId).lean();
    if (!deleted) {
      return res.status(404).json({ message: 'Note item not found' });
    }
    const publicId = deleted.pages?.[0]?.cloudinaryPublicId;
    if (publicId) await deleteNoteAssetFromCloudinary(publicId);
    return res.json({ message: 'Note deleted', deletedId: deleted._id });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to delete note', error: err.message });
  }
});

module.exports = router;
