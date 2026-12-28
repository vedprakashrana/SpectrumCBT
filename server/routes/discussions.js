const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const DoubtPost = require('../models/DoubtPost');
const DoubtComment = require('../models/DoubtComment');
const { protect } = require('../middleware/auth');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'doubts');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    cb(null, UPLOAD_DIR);
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.png';
    cb(null, `doubt-${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, JPEG, PNG, and WEBP images (max 5 MB) are allowed'));
    }
  },
});

router.use(protect);

/**
 * GET /api/discussions
 */
router.get('/', async (req, res) => {
  try {
    const { exam, subject, status, search, sort = 'newest' } = req.query;
    const filter = {};
    if (exam) filter.exam = exam;
    if (subject) filter.subject = subject;
    if (status) filter.status = status;
    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim(), 'i');
      filter.$or = [{ title: regex }, { description: regex }, { chapter: regex }];
    }

    let posts = await DoubtPost.find(filter)
      .sort({ createdAt: -1 })
      .populate('authorId', 'name role targetExam')
      .limit(100);

    if (sort === 'upvoted') {
      posts = posts.sort((a, b) => (b.upvotes?.length || 0) - (a.upvotes?.length || 0));
    }

    return res.json({ posts });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load discussions', error: err.message });
  }
});

/**
 * POST /api/discussions
 */
router.post('/', upload.single('image'), async (req, res) => {
  try {
    const { title, description, exam = 'JEE_MAIN', subject = 'Physics', chapter = '' } = req.body;
    if (!title || !description) {
      return res.status(400).json({ message: 'Title and description are required' });
    }

    const imageUrl = req.file ? `/uploads/doubts/${req.file.filename}` : '';
    const post = await DoubtPost.create({
      authorId: req.user._id,
      title: String(title).trim(),
      description: String(description).trim(),
      exam,
      subject,
      chapter: String(chapter || '').trim(),
      imageUrl,
    });

    const populated = await DoubtPost.findById(post._id).populate(
      'authorId',
      'name role targetExam'
    );
    return res.status(201).json({ post: populated });
  } catch (err) {
    return res.status(400).json({ message: err.message || 'Failed to create doubt post' });
  }
});

/**
 * GET /api/discussions/:postId
 */
router.get('/:postId', async (req, res) => {
  try {
    const post = await DoubtPost.findById(req.params.postId).populate(
      'authorId',
      'name role targetExam'
    );
    if (!post) {
      return res.status(404).json({ message: 'Doubt post not found' });
    }

    const comments = await DoubtComment.find({ postId: post._id })
      .sort({ isVerifiedSolution: -1, createdAt: 1 })
      .populate('authorId', 'name role targetExam');

    return res.json({ post, comments });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load doubt thread', error: err.message });
  }
});

/**
 * DELETE /api/discussions/:postId
 */
router.delete('/:postId', async (req, res) => {
  try {
    const post = await DoubtPost.findById(req.params.postId);
    if (!post) {
      return res.status(404).json({ message: 'Doubt post not found' });
    }

    const isOwner = String(post.authorId) === String(req.user._id);
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Not authorized to delete this post' });
    }

    await DoubtComment.deleteMany({ postId: post._id });
    await DoubtPost.deleteOne({ _id: post._id });
    return res.json({ message: 'Post deleted' });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to delete post', error: err.message });
  }
});

/**
 * POST /api/discussions/:postId/upvote
 */
router.post('/:postId/upvote', async (req, res) => {
  try {
    const post = await DoubtPost.findById(req.params.postId);
    if (!post) {
      return res.status(404).json({ message: 'Doubt post not found' });
    }

    const uid = String(req.user._id);
    const exists = post.upvotes.some((id) => String(id) === uid);
    if (exists) {
      post.upvotes = post.upvotes.filter((id) => String(id) !== uid);
    } else {
      post.upvotes.push(req.user._id);
    }

    await post.save();
    return res.json({ upvotes: post.upvotes });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to toggle upvote', error: err.message });
  }
});

/**
 * POST /api/discussions/:postId/comments
 */
router.post('/:postId/comments', upload.single('image'), async (req, res) => {
  try {
    const post = await DoubtPost.findById(req.params.postId);
    if (!post) {
      return res.status(404).json({ message: 'Doubt post not found' });
    }

    const text = String(req.body.text || '').trim();
    const imageUrl = req.file ? `/uploads/doubts/${req.file.filename}` : '';
    if (!text && !imageUrl) {
      return res.status(400).json({ message: 'Please enter a reply or attach a solution image' });
    }

    const comment = await DoubtComment.create({
      postId: post._id,
      authorId: req.user._id,
      text,
      imageUrl,
    });

    post.commentsCount = (post.commentsCount || 0) + 1;
    await post.save();

    const populated = await DoubtComment.findById(comment._id).populate(
      'authorId',
      'name role targetExam'
    );
    return res.status(201).json({ comment: populated, commentsCount: post.commentsCount });
  } catch (err) {
    return res.status(400).json({ message: err.message || 'Failed to add reply' });
  }
});

/**
 * DELETE /api/discussions/:postId/comments/:commentId
 */
router.delete('/:postId/comments/:commentId', async (req, res) => {
  try {
    const comment = await DoubtComment.findOne({
      _id: req.params.commentId,
      postId: req.params.postId,
    });
    if (!comment) {
      return res.status(404).json({ message: 'Comment not found' });
    }

    const isOwner = String(comment.authorId) === String(req.user._id);
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Not authorized to delete this comment' });
    }

    await DoubtComment.deleteOne({ _id: comment._id });
    const post = await DoubtPost.findById(req.params.postId);
    if (post) {
      post.commentsCount = Math.max((post.commentsCount || 1) - 1, 0);
      await post.save();
    }

    return res.json({ message: 'Comment deleted' });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to delete comment', error: err.message });
  }
});

/**
 * PATCH /api/discussions/:postId/comments/:commentId/mark-solved
 */
router.patch('/:postId/comments/:commentId/mark-solved', async (req, res) => {
  try {
    const post = await DoubtPost.findById(req.params.postId);
    if (!post) {
      return res.status(404).json({ message: 'Doubt post not found' });
    }

    const isOwner = String(post.authorId) === String(req.user._id);
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Only the post author or an Admin can mark a verified solution' });
    }

    await DoubtComment.updateMany({ postId: post._id }, { $set: { isVerifiedSolution: false } });
    const comment = await DoubtComment.findOneAndUpdate(
      { _id: req.params.commentId, postId: post._id },
      { $set: { isVerifiedSolution: true } },
      { new: true }
    ).populate('authorId', 'name role targetExam');

    if (!comment) {
      return res.status(404).json({ message: 'Comment not found' });
    }

    post.status = 'solved';
    await post.save();

    return res.json({ post, comment });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to mark solution', error: err.message });
  }
});

module.exports = router;
