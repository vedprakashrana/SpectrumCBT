const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const User = require('../models/User');
const Question = require('../models/Question');
const Test = require('../models/Test');
const TestSeries = require('../models/TestSeries');
const Enrollment = require('../models/Enrollment');
const PaymentOrder = require('../models/PaymentOrder');
const SiteSettings = require('../models/SiteSettings');
const PracticeBuilderConfig = require('../models/PracticeBuilderConfig');
const PricingAuditLog = require('../models/PricingAuditLog');
const StudentEntitlement = require('../models/StudentEntitlement');
const EntitlementAuditLog = require('../models/EntitlementAuditLog');
const NotePlaylist = require('../models/NotePlaylist');
const TestAttempt = require('../models/TestAttempt');
const { protect, authorizeRoles } = require('../middleware/auth');
const { resolveUserEntitlements } = require('../utils/entitlements');
const { syncDefaultTestSeries, enforceSeriesExclusivity } = require('../utils/testSeriesSync');
const {
  generateQuestions,
  regenerateQuestion,
  translateTestToHindi,
} = require('../services/aiService');
const {
  extractTextFromPdf,
  parseQuestionsLocally,
} = require('../services/pdfParserService');
const { classifyTestStatus } = require('../utils/testStatus');
const { normalizeSubjectName, detectStandardChapter } = require('../constants/ncertChapters');
const {
  resolveCloudinaryFolder,
  uploadBufferToCloudinary,
} = require('../utils/cloudinary');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

const uploadQuestionImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, JPEG, PNG, WEBP, and GIF images (max 10 MB) are allowed'));
    }
  },
});

router.use(protect, authorizeRoles('admin'));

/**
 * POST /api/admin/upload-image
 * Uploads an image directly to Cloudinary via upload_stream (no MongoDB/disk fallback).
 * Supports ?folder=thumbnails|questions|payment-proofs (default: spectrum-cbt/questions).
 */
router.post('/upload-image', uploadQuestionImage.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Please attach an image file' });
    }

    const folder = resolveCloudinaryFolder(req.query.folder || req.body?.folder || 'questions');
    const result = await uploadBufferToCloudinary(req.file.buffer, folder);

    return res.status(201).json({
      success: true,
      url: result.secure_url,
      publicId: result.public_id,
      imageUrl: result.secure_url,
    });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message || 'Failed to upload image' });
  }
});

/**
 * POST /api/admin/tests/import-pdf
 * Extract questions from an uploaded PYQ / Question Paper PDF locally (zero AI API calls)
 * and save them as a draft test for review & publishing.
 */
router.post('/tests/import-pdf', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Please upload a PDF file' });
    }

    const {
      title,
      exam = 'JEE_MAIN',
      testType = 'PYQ',
      subject = 'Physics',
      chapter = 'PYQ / Imported Paper',
      durationMinutes = 180,
      year,
      shift = '',
    } = req.body;

    const text = await extractTextFromPdf(req.file.buffer);
    const parsedQuestions = parseQuestionsLocally({
      text,
      exam,
      defaultSubject: subject,
      defaultChapter: chapter,
    });

    if (!parsedQuestions.length) {
      return res.status(422).json({
        message:
          'Could not detect numbered questions (e.g., 1., Q1., (A)-(D)) in this PDF. Ensure the PDF has selectable text rather than scanned images.',
      });
    }

    const questionDocs = await Question.insertMany(
      parsedQuestions.map((q) => ({
        ...q,
        createdBy: req.user._id,
        isAiGenerated: false,
      }))
    );

    const totalMarks = questionDocs.reduce((sum, q) => sum + (q.marks || 4), 0);
    const baseName = req.file.originalname.replace(/\.pdf$/i, '');
    const testTitle =
      title && String(title).trim()
        ? String(title).trim()
        : `Spectrum ${exam.replace('_', ' ')} — ${baseName}`;

    const test = await Test.create({
      title: testTitle,
      exam,
      testType,
      ...(year ? { year: Number(year) } : {}),
      ...(shift ? { shift: String(shift).trim() } : {}),
      durationMinutes: Math.max(Number(durationMinutes) || 180, 5),
      totalMarks: Math.max(totalMarks, 1),
      questions: questionDocs.map((q) => q._id),
      status: 'draft',
      showResultImmediately: true,
      createdBy: req.user._id,
    });

    return res.status(201).json({
      test,
      questions: questionDocs,
      extractedCount: questionDocs.length,
    });
  } catch (err) {
    return res.status(500).json({
      message: err.message || 'Failed to parse PDF and create draft test',
    });
  }
});

/**
 * GET /api/admin/students
 * Returns registered student accounts with summary KPIs, entitlements, last transaction,
 * search/filter support, and optional pagination.
 */
router.get('/students', async (req, res) => {
  try {
    const [students, attemptCounts, latestOrders] = await Promise.all([
      User.find({ role: 'student' })
        .select('name email targetExam isVerified createdAt')
        .sort({ createdAt: -1 })
        .lean(),
      TestAttempt.aggregate([
        { $match: { status: 'submitted' } },
        { $group: { _id: '$studentId', count: { $sum: 1 } } },
      ]),
      PaymentOrder.aggregate([
        { $sort: { createdAt: -1 } },
        {
          $group: {
            _id: '$userId',
            doc: {
              $first: {
                _id: '$_id',
                amount: '$amount',
                currency: '$currency',
                method: '$method',
                status: '$status',
                purchaseType: '$purchaseType',
                razorpayPaymentId: '$razorpayPaymentId',
                utrOrTxnId: '$utrOrTxnId',
                createdAt: '$createdAt',
              },
            },
          },
        },
      ]),
    ]);

    const attemptMap = new Map(attemptCounts.map((a) => [String(a._id), a.count]));
    const orderMap = new Map(latestOrders.map((o) => [String(o._id), o.doc]));

    const nowMs = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    let premiumCount = 0;
    let freeCount = 0;
    let expiringSoonCount = 0;

    const allEnriched = await Promise.all(
      students.map(async (s) => {
        const ent = await resolveUserEntitlements(s);
        if (ent.isPremium) premiumCount += 1;
        else freeCount += 1;

        if (ent.expiresAt) {
          const expMs = new Date(ent.expiresAt).getTime();
          if (expMs > nowMs && expMs - nowMs <= sevenDaysMs) {
            expiringSoonCount += 1;
          }
        }

        return {
          _id: s._id,
          name: s.name,
          email: s.email,
          targetExam: s.targetExam || 'JEE_MAIN',
          isVerified: s.isVerified !== false,
          attemptCount: attemptMap.get(String(s._id)) || 0,
          createdAt: s.createdAt,
          lastTransaction: orderMap.get(String(s._id)) || null,
          entitlements: {
            isPremium: ent.isPremium,
            activePlan: ent.activePlan,
            capabilities: ent.capabilities,
            source: ent.source,
            sources: ent.sources,
            expiresAt: ent.expiresAt,
            adminGrantStatus: ent.adminGrantStatus,
            adminGrant: ent.adminGrant,
          },
        };
      })
    );

    const search = String(req.query.search || '').trim().toLowerCase();
    const plan = String(req.query.plan || 'all').toLowerCase();
    const source = String(req.query.source || 'all').toLowerCase();
    const capability = String(req.query.capability || 'all');

    const filtered = allEnriched.filter((s) => {
      if (search) {
        const matchName = String(s.name || '').toLowerCase().includes(search);
        const matchEmail = String(s.email || '').toLowerCase().includes(search);
        if (!matchName && !matchEmail) return false;
      }
      if (plan === 'premium' && !s.entitlements.isPremium) return false;
      if (plan === 'free' && s.entitlements.isPremium) return false;

      if (source !== 'all') {
        const sources = s.entitlements.sources || [];
        if (source === 'none') {
          if (sources.length > 0) return false;
        } else if (!sources.includes(source) && s.entitlements.source !== source) {
          return false;
        }
      }

      if (capability !== 'all') {
        const caps = s.entitlements.capabilities || {};
        if (capability === 'customPractice' && !caps.customPractice) return false;
        if (capability === 'paidNotes' && !caps.hasAnyPaidNotes) return false;
        if (capability === 'paidTestSeries' && !caps.hasAnyPaidTestSeries) return false;
      }

      return true;
    });

    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 15));
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const pagedStudents = hasPagination
      ? filtered.slice((page - 1) * limit, page * limit)
      : filtered;

    return res.json({
      summary: {
        totalAccounts: allEnriched.length,
        premiumCount,
        freeCount,
        expiringSoonCount,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
      students: pagedStudents,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load students', error: err.message });
  }
});

/**
 * GET /api/admin/dashboard-stats
 */
router.get('/dashboard-stats', async (_req, res) => {
  try {
    const now = new Date();
    const [totalStudents, allTests, totalQuestions, totalAttempts, attemptCounts, recentAttempts] =
      await Promise.all([
        User.countDocuments({ role: 'student' }),
        Test.find({ isCustomPractice: { $ne: true } }).sort({ createdAt: -1 }),
        Question.countDocuments(),
        TestAttempt.countDocuments({ status: 'submitted' }),
        TestAttempt.aggregate([
          { $match: { status: 'submitted' } },
          { $group: { _id: '$testId', count: { $sum: 1 } } },
        ]),
        TestAttempt.find()
          .sort({ createdAt: -1 })
          .limit(10)
          .populate('studentId', 'name email targetExam')
          .populate('testId', 'title exam totalMarks'),
      ]);

    const attemptMap = new Map(attemptCounts.map((a) => [String(a._id), a.count]));

    let liveTests = 0;
    let upcomingTests = 0;
    let draftTests = 0;
    let completedTests = 0;

    const tests = allTests.map((t) => {
      const lifecycleStatus = classifyTestStatus(t, now);
      if (lifecycleStatus === 'live') liveTests += 1;
      else if (lifecycleStatus === 'upcoming') upcomingTests += 1;
      else if (lifecycleStatus === 'draft') draftTests += 1;
      else if (lifecycleStatus === 'completed') completedTests += 1;

      return {
        _id: t._id,
        title: t.title,
        exam: t.exam,
        testType: t.testType,
        year: t.year || null,
        shift: t.shift || '',
        durationMinutes: t.durationMinutes,
        totalMarks: t.totalMarks,
        questionCount: Array.isArray(t.questions) ? t.questions.length : 0,
        status: t.status,
        lifecycleStatus,
        startTime: t.startTime || null,
        endTime: t.endTime || null,
        attemptCount: attemptMap.get(String(t._id)) || 0,
        createdAt: t.createdAt,
      };
    });

    return res.json({
      stats: {
        totalStudents,
        totalTests: allTests.length,
        publishedTests: liveTests + upcomingTests,
        liveTests,
        upcomingTests,
        draftTests,
        completedTests,
        totalQuestions,
        totalAttempts,
      },
      tests,
      recentAttempts,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load dashboard stats', error: err.message });
  }
});

function buildGenerationBatches({ exam, testType, subject, chapter, count, paperVariant }) {
  if (testType === 'FULL_MOCK') {
    if (exam === 'JEE_MAIN') {
      return ['Physics', 'Chemistry', 'Mathematics'].flatMap((subj) => [
        {
          subject: subj,
          chapter: `Full ${subj} Syllabus (Class 11 & 12 — Section A)`,
          count: 15,
          typeConstraint: 'MCQ_SINGLE only (4 options)',
          negativeMarksOverride: 1,
          label: `${subj} batch 1 of 2 (15 MCQs)`,
        },
        {
          subject: subj,
          chapter: `Full ${subj} Syllabus (Class 11 & 12 — Section A & B)`,
          count: 10,
          typeConstraint: '5 MCQ_SINGLE and 5 NUMERICAL questions',
          negativeMarksOverride: 1,
          label: `${subj} batch 2 of 2 (5 MCQs + 5 Numericals)`,
        },
      ]);
    }

    if (exam === 'NEET') {
      const makeChunks = (subj, total, prefix) => {
        const chunks = [];
        const totalBatches = Math.ceil(total / 10);
        let rem = total;
        let idx = 1;
        while (rem > 0) {
          const size = Math.min(rem, 10);
          chunks.push({
            subject: subj,
            chapter: `Full ${subj} Syllabus (Part ${idx}/${totalBatches})`,
            count: size,
            typeConstraint: 'MCQ_SINGLE only (4 options)',
            negativeMarksOverride: 1,
            label: `${prefix} batch ${idx} of ${totalBatches}`,
          });
          rem -= size;
          idx += 1;
        }
        return chunks;
      };

      return [
        ...makeChunks('Physics', 45, 'Physics'),
        ...makeChunks('Chemistry', 45, 'Chemistry'),
        ...makeChunks('Botany', 45, 'Botany'),
        ...makeChunks('Zoology', 45, 'Zoology'),
      ];
    }

    if (exam === 'JEE_ADVANCED') {
      const paperLabel = paperVariant || 'Paper 1';
      return ['Physics', 'Chemistry', 'Mathematics'].flatMap((subj) => [
        {
          subject: subj,
          chapter: `Full ${subj} Syllabus (${paperLabel} — Part 1/2)`,
          count: 9,
          typeConstraint:
            'Mix of MCQ_SINGLE (4 questions) and MCQ_MULTI (5 questions)',
          negativeMarksOverride: null,
          label: `${subj} batch 1 of 2 (${paperLabel})`,
        },
        {
          subject: subj,
          chapter: `Full ${subj} Syllabus (${paperLabel} — Part 2/2)`,
          count: 9,
          typeConstraint:
            'Mix of MCQ_MULTI (1 question), NUMERICAL non-negative integers (4 questions), and Match-the-List formatted as MCQ_SINGLE (4 questions)',
          negativeMarksOverride: null,
          label: `${subj} batch 2 of 2 (${paperLabel})`,
        },
      ]);
    }
  }

  const safeCount = Math.min(Math.max(Number(count) || 5, 1), 180);
  const subjects = String(subject || 'Physics')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const subjectList = subjects.length ? subjects : ['Physics'];

  const batches = [];
  const basePerSubject = Math.floor(safeCount / subjectList.length);
  let remainder = safeCount % subjectList.length;

  for (const subj of subjectList) {
    let subjCount = basePerSubject + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder -= 1;
    if (subjCount <= 0) continue;

    const totalChunks = Math.ceil(subjCount / 15);
    let chunkIdx = 1;
    while (subjCount > 0) {
      const chunkSize = Math.min(subjCount, 15);
      batches.push({
        subject: subj,
        chapter: chapter || 'Mixed Chapters',
        count: chunkSize,
        typeConstraint: '',
        negativeMarksOverride: null,
        label: `${subj} batch ${chunkIdx} of ${totalChunks}`,
      });
      subjCount -= chunkSize;
      chunkIdx += 1;
    }
  }

  return batches;
}

/**
 * POST /api/admin/ai/generate-test
 */
router.post('/ai/generate-test', async (req, res) => {
  const isStream = Boolean(req.body?.stream);
  const writeStreamEvent = (obj) => {
    if (isStream && !res.writableEnded) {
      res.write(`${JSON.stringify(obj)}\n`);
    }
  };

  try {
    const {
      title,
      exam = 'JEE_MAIN',
      testType = 'CHAPTER_TEST',
      subject = 'Physics',
      chapter = 'Mixed Chapters',
      difficultyRatio = { easy: 30, medium: 50, hard: 20 },
      count = 5,
      durationMinutes = 60,
      topicNotes = '',
      paperVariant = 'Paper 1',
    } = req.body;

    const batches = buildGenerationBatches({
      exam,
      testType,
      subject,
      chapter,
      count,
      paperVariant,
    });

    if (isStream) {
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('X-Accel-Buffering', 'no');
    }

    const allGenerated = [];
    for (let i = 0; i < batches.length; i += 1) {
      const b = batches[i];
      writeStreamEvent({
        type: 'progress',
        step: i + 1,
        totalSteps: batches.length,
        message: `Generating ${b.label} (${i + 1}/${batches.length})...`,
      });

      const batchQuestions = await generateQuestions({
        exam,
        subject: b.subject,
        chapter: b.chapter,
        difficultyRatio,
        count: b.count,
        topicNotes,
        typeConstraint: b.typeConstraint,
        negativeMarksOverride: b.negativeMarksOverride,
      });

      allGenerated.push(...batchQuestions);
    }

    if (!allGenerated.length) {
      if (isStream) {
        writeStreamEvent({ type: 'error', message: 'AI did not return any questions' });
        return res.end();
      }
      return res.status(502).json({ message: 'AI did not return any questions' });
    }

    writeStreamEvent({
      type: 'progress',
      step: batches.length,
      totalSteps: batches.length,
      message: `Saving ${allGenerated.length} questions to MongoDB...`,
    });

    const questionDocs = await Question.insertMany(
      allGenerated.map((q) => ({
        ...q,
        createdBy: req.user._id,
        isAiGenerated: true,
      }))
    );

    const totalMarks = questionDocs.reduce((sum, q) => sum + (q.marks || 4), 0);
    const defaultTitle =
      title && String(title).trim()
        ? String(title).trim()
        : testType === 'FULL_MOCK'
          ? `Spectrum ${exam.replace('_', ' ')} Full Mock${exam === 'JEE_ADVANCED' ? ` (${paperVariant})` : ''} #1`
          : `Spectrum ${exam.replace('_', ' ')} — ${subject}: ${chapter}`;

    const test = await Test.create({
      title: defaultTitle,
      exam,
      testType,
      durationMinutes: Math.max(Number(durationMinutes) || 60, 1),
      totalMarks: Math.max(totalMarks, 1),
      questions: questionDocs.map((q) => q._id),
      status: 'draft',
      showResultImmediately: true,
      createdBy: req.user._id,
    });

    if (isStream) {
      writeStreamEvent({ type: 'done', test, questions: questionDocs });
      return res.end();
    }

    return res.status(201).json({ test, questions: questionDocs });
  } catch (err) {
    if (isStream) {
      writeStreamEvent({
        type: 'error',
        message: err.message || 'Failed to generate test with AI',
      });
      return res.end();
    }
    return res.status(err.status || 500).json({
      message: err.message || 'Failed to generate test with AI',
    });
  }
});

/**
 * POST /api/admin/ai/regenerate-question/:questionId
 */
router.post('/ai/regenerate-question/:questionId', async (req, res) => {
  try {
    const question = await Question.findById(req.params.questionId);
    if (!question) {
      return res.status(404).json({ message: 'Question not found' });
    }

    const { instruction = 'Make it harder with fresh numerical values' } = req.body;
    const regenerated = await regenerateQuestion({ question, instruction });

    question.subject = regenerated.subject;
    question.chapter = regenerated.chapter;
    question.conceptTag = regenerated.conceptTag;
    question.difficulty = regenerated.difficulty;
    question.questionType = regenerated.questionType;
    question.questionText = regenerated.questionText;
    question.options = regenerated.options;
    question.correctAnswer = regenerated.correctAnswer;
    question.solution = regenerated.solution;
    question.marks = regenerated.marks;
    question.negativeMarks = regenerated.negativeMarks;
    question.isAiGenerated = true;

    await question.save();
    return res.json({ question });
  } catch (err) {
    return res.status(err.status || 500).json({
      message: err.message || 'Failed to regenerate question',
    });
  }
});

/**
 * POST /api/admin/ai/translate-test/:testId
 */
router.post('/ai/translate-test/:testId', async (req, res) => {
  try {
    const test = await Test.findById(req.params.testId).populate('questions');
    if (!test) {
      return res.status(404).json({ message: 'Test not found' });
    }

    const translations = await translateTestToHindi({ questions: test.questions });
    const mapById = new Map(translations.map((t) => [String(t.id), t]));

    let translatedCount = 0;
    await Promise.all(
      test.questions.map(async (q) => {
        const tr = mapById.get(String(q._id));
        if (tr) {
          q.questionTextHi = tr.questionTextHi || '';
          q.optionsHi = Array.isArray(tr.optionsHi) ? tr.optionsHi : [];
          q.solutionHi = tr.solutionHi || '';
          await q.save();
          translatedCount += 1;
        }
      })
    );

    const updatedTest = await Test.findById(test._id).populate('questions');
    return res.json({ test: updatedTest, translatedCount });
  } catch (err) {
    return res.status(err.status || 500).json({
      message: err.message || 'Failed to translate test to Hindi',
    });
  }
});

/**
 * GET /api/admin/questions
 * Supports exam, subject, chapter, difficulty, questionType, search filters
 * and returns aggregated subjectCounts & chapterCounts from MongoDB.
 */
router.get('/questions', async (req, res) => {
  try {
    const { exam, subject, chapter, difficulty, questionType, category, isPYQ, search, limit } = req.query;
    const filter = {};

    if (exam) filter.exam = exam;
    if (subject) filter.subject = new RegExp(`^${String(subject).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    if (chapter) filter.chapter = new RegExp(`^${String(chapter).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    if (difficulty) filter.difficulty = difficulty;
    if (questionType) filter.questionType = questionType;
    if (category) filter.category = new RegExp(`^${String(category).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    if (isPYQ === 'true') filter.isPYQ = true;
    if (isPYQ === 'false') filter.isPYQ = { $ne: true };
    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ questionText: regex }, { chapter: regex }, { conceptTag: regex }, { subject: regex }];
    }

    const subjectMatch = {};
    if (exam) subjectMatch.exam = exam;

    const chapterMatch = { ...subjectMatch };
    if (subject) chapterMatch.subject = filter.subject;

    const maxLimit = Math.min(Math.max(Number(limit) || 500, 1), 2000);

    const [questions, totalMatching, subjectAgg, chapterAgg] = await Promise.all([
      Question.find(filter).sort({ subject: 1, chapter: 1, createdAt: -1 }).limit(maxLimit),
      Question.countDocuments(filter),
      Question.aggregate([
        { $match: subjectMatch },
        { $group: { _id: '$subject', count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      Question.aggregate([
        { $match: chapterMatch },
        { $group: { _id: { chapter: '$chapter', subject: '$subject' }, count: { $sum: 1 } } },
        { $sort: { '_id.subject': 1, '_id.chapter': 1 } },
      ]),
    ]);

    const subjectCounts = subjectAgg
      .filter((s) => s._id)
      .map((s) => ({ subject: s._id, count: s.count }));

    const chapterCounts = chapterAgg
      .filter((c) => c._id?.chapter)
      .map((c) => ({
        chapter: c._id.chapter,
        subject: c._id.subject || 'General',
        count: c.count,
      }));

    return res.json({
      questions,
      totalMatching,
      subjectCounts,
      chapterCounts,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to fetch questions', error: err.message });
  }
});

/**
 * POST /api/admin/questions
 */
router.post('/questions', async (req, res) => {
  try {
    const resolvedSubject = normalizeSubjectName(req.body.subject);
    const resolvedChapter = detectStandardChapter({
      subject: resolvedSubject,
      chapter: req.body.chapter,
      questionText: req.body.questionText,
      conceptTag: req.body.conceptTag,
    });
    const question = await Question.create({
      ...req.body,
      subject: resolvedSubject,
      chapter: resolvedChapter,
      createdBy: req.user._id,
      isAiGenerated: Boolean(req.body.isAiGenerated),
    });
    return res.status(201).json({ question });
  } catch (err) {
    return res.status(400).json({ message: 'Failed to create question', error: err.message });
  }
});

/**
 * PUT /api/admin/questions/:id
 */
router.put('/questions/:id', async (req, res) => {
  try {
    const updates = { ...req.body };
    if (updates.subject !== undefined) {
      updates.subject = normalizeSubjectName(updates.subject);
    }
    if (updates.chapter !== undefined || updates.subject !== undefined) {
      updates.chapter = detectStandardChapter({
        subject: updates.subject || req.body.subject,
        chapter: updates.chapter,
        questionText: updates.questionText,
        conceptTag: updates.conceptTag,
      });
    }
    const question = await Question.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!question) {
      return res.status(404).json({ message: 'Question not found' });
    }
    return res.json({ question });
  } catch (err) {
    return res.status(400).json({ message: 'Failed to update question', error: err.message });
  }
});

/**
 * DELETE /api/admin/questions/:id
 */
router.delete('/questions/:id', async (req, res) => {
  try {
    const deleted = await Question.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Question not found' });
    }
    await Test.updateMany(
      { questions: deleted._id },
      { $pull: { questions: deleted._id } }
    );
    return res.json({ message: 'Question deleted' });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to delete question', error: err.message });
  }
});

/**
 * POST /api/admin/questions/cleanup-to-live
 * Keeps ONLY questions referenced by currently published/live test(s) and deletes all other questions.
 */
router.post('/questions/cleanup-to-live', async (_req, res) => {
  try {
    const liveTests = await Test.find({ status: 'published' }).sort({ createdAt: -1 });
    if (!liveTests || liveTests.length === 0) {
      return res.status(400).json({
        message: 'No published/live test found. Cleanup aborted to prevent deleting all questions.',
      });
    }

    const liveQuestionIds = [];
    const seen = new Set();
    for (const t of liveTests) {
      for (const qId of t.questions || []) {
        const str = String(qId);
        if (!seen.has(str)) {
          seen.add(str);
          liveQuestionIds.push(qId);
        }
      }
    }

    if (liveQuestionIds.length === 0) {
      return res.status(400).json({
        message: 'Published test(s) have 0 questions. Cleanup aborted.',
      });
    }

    const deleteResult = await Question.deleteMany({ _id: { $nin: liveQuestionIds } });
    const keptCount = await Question.countDocuments();

    return res.json({
      keptCount,
      deletedCount: deleteResult.deletedCount || 0,
      liveTestTitle: liveTests.map((t) => t.title).join(', '),
      liveTestCount: liveTests.length,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to clean up Question Bank', error: err.message });
  }
});

/**
 * POST /api/admin/questions/reclassify-chapters
 * Re-classifies all existing questions in MongoDB into the strict NCERT Subject & Chapter hierarchy.
 */
router.post('/questions/reclassify-chapters', async (_req, res) => {
  try {
    const allQuestions = await Question.find(
      {},
      '_id subject chapter questionText conceptTag options'
    ).lean();

    const ops = [];
    const breakdown = {};

    for (const q of allQuestions) {
      const nextSubject = normalizeSubjectName(q.subject);
      const optionStr = Array.isArray(q.options) ? q.options.join(' ') : '';
      const nextChapter = detectStandardChapter({
        subject: nextSubject,
        chapter: q.chapter,
        questionText: `${q.questionText || ''} ${optionStr}`,
        conceptTag: q.conceptTag || '',
      });

      if (!breakdown[nextSubject]) breakdown[nextSubject] = {};
      breakdown[nextSubject][nextChapter] = (breakdown[nextSubject][nextChapter] || 0) + 1;

      if (q.subject !== nextSubject || q.chapter !== nextChapter) {
        ops.push({
          updateOne: {
            filter: { _id: q._id },
            update: { $set: { subject: nextSubject, chapter: nextChapter } },
          },
        });
      }
    }

    if (ops.length > 0) {
      await Question.bulkWrite(ops);
    }

    return res.json({
      totalQuestions: allQuestions.length,
      updatedCount: ops.length,
      breakdown,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to re-classify chapters', error: err.message });
  }
});

/**
 * POST /api/admin/tests/from-bank
 * Creates a Test referencing existing Question IDs from the Question Bank (no duplication)
 */
router.post('/tests/from-bank', async (req, res) => {
  try {
    const {
      title,
      exam = 'JEE_MAIN',
      testType = 'PART_TEST',
      year,
      shift = '',
      durationMinutes = 180,
      startTime,
      endTime,
      showResultImmediately = true,
      status = 'draft',
      questionIds,
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Test title is required' });
    }
    if (!['JEE_MAIN', 'JEE_ADVANCED', 'NEET'].includes(exam)) {
      return res.status(400).json({ message: `Invalid exam type: ${exam}` });
    }
    if (!Array.isArray(questionIds) || questionIds.length === 0) {
      return res.status(400).json({ message: 'Select at least 1 question from the Question Bank' });
    }

    const uniqueIds = [...new Set(questionIds.map((id) => String(id)))];
    const foundQuestions = await Question.find({ _id: { $in: uniqueIds } });
    if (foundQuestions.length === 0) {
      return res.status(400).json({ message: 'None of the selected questions were found' });
    }

    const qMap = new Map(foundQuestions.map((q) => [String(q._id), q]));
    const orderedQuestions = uniqueIds.map((id) => qMap.get(id)).filter(Boolean);
    const totalMarks = orderedQuestions.reduce((sum, q) => sum + (Number(q.marks) || 4), 0);

    const resolvedType = ['FULL_MOCK', 'PART_TEST', 'CHAPTER_TEST', 'PYQ'].includes(testType)
      ? testType
      : 'PART_TEST';

    const test = await Test.create({
      title: String(title).trim(),
      exam,
      testType: resolvedType,
      ...(resolvedType === 'PYQ' && year ? { year: Number(year) } : {}),
      ...(resolvedType === 'PYQ' && shift ? { shift: String(shift).trim() } : {}),
      ...(startTime ? { startTime: new Date(startTime) } : {}),
      ...(endTime ? { endTime: new Date(endTime) } : {}),
      durationMinutes: Math.max(Number(durationMinutes) || 180, 5),
      totalMarks: Math.max(totalMarks, 1),
      questions: orderedQuestions.map((q) => q._id),
      status: ['draft', 'published'].includes(status) ? status : 'draft',
      showResultImmediately: Boolean(showResultImmediately),
      createdBy: req.user._id,
    });

    return res.status(201).json({ test, testId: test._id });
  } catch (err) {
    return res.status(400).json({ message: err.message || 'Failed to create test from bank' });
  }
});

/**
 * GET /api/admin/tests
 */
router.get('/tests', async (req, res) => {
  try {
    const { status, exam } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (exam) filter.exam = exam;

    const tests = await Test.find(filter)
      .sort({ createdAt: -1 })
      .populate('createdBy', 'name email');
    return res.json({ tests });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to fetch tests', error: err.message });
  }
});

/**
 * POST /api/admin/tests/manual
 * Create a new manual test (draft or published) with metadata.
 */
router.post('/tests/manual', async (req, res) => {
  try {
    const {
      title,
      exam = 'JEE_MAIN',
      testType = 'FULL_MOCK',
      year,
      shift = '',
      durationMinutes = 180,
      status = 'draft',
      startTime,
      endTime,
      showResultImmediately = true,
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Test title is required' });
    }

    const test = await Test.create({
      title: String(title).trim(),
      exam,
      testType,
      ...(year ? { year: Number(year) } : {}),
      ...(shift ? { shift: String(shift).trim() } : {}),
      durationMinutes: Math.max(Number(durationMinutes) || 180, 1),
      totalMarks: 1,
      questions: [],
      status: ['draft', 'published', 'archived'].includes(status) ? status : 'draft',
      ...(startTime ? { startTime: new Date(startTime) } : {}),
      ...(endTime ? { endTime: new Date(endTime) } : {}),
      showResultImmediately: Boolean(showResultImmediately),
      createdBy: req.user._id,
    });

    return res.status(201).json({ test });
  } catch (err) {
    return res.status(400).json({ message: err.message || 'Failed to create manual test' });
  }
});

async function recalculateTestMarks(testId) {
  const test = await Test.findById(testId).populate('questions');
  if (!test) return null;
  const total = test.questions.reduce((sum, q) => sum + (q.marks || 4), 0);
  test.totalMarks = Math.max(total, 1);
  await test.save();
  return test;
}

/**
 * POST /api/admin/tests/:testId/questions
 * Add a newly created manual question OR attach an existing questionId from Question Bank.
 */
router.post('/tests/:testId/questions', async (req, res) => {
  try {
    const test = await Test.findById(req.params.testId);
    if (!test) {
      return res.status(404).json({ message: 'Test not found' });
    }

    let question;
    if (req.body.questionId) {
      question = await Question.findById(req.body.questionId);
      if (!question) {
        return res.status(404).json({ message: 'Question not found in bank' });
      }
      if (!test.questions.some((id) => String(id) === String(question._id))) {
        test.questions.push(question._id);
        await test.save();
      }
    } else {
      question = await Question.create({
        ...req.body,
        exam: req.body.exam || test.exam,
        isAiGenerated: false,
        createdBy: req.user._id,
      });
      test.questions.push(question._id);
      await test.save();
    }

    const updatedTest = await recalculateTestMarks(test._id);
    return res.status(201).json({ test: updatedTest, question });
  } catch (err) {
    return res.status(400).json({ message: err.message || 'Failed to add question to test' });
  }
});

/**
 * PUT /api/admin/tests/:testId/questions/:questionId
 * Edit an existing question inside a test.
 */
router.put('/tests/:testId/questions/:questionId', async (req, res) => {
  try {
    const question = await Question.findByIdAndUpdate(req.params.questionId, req.body, {
      new: true,
      runValidators: true,
    });
    if (!question) {
      return res.status(404).json({ message: 'Question not found' });
    }
    const updatedTest = await recalculateTestMarks(req.params.testId);
    if (!updatedTest) {
      return res.status(404).json({ message: 'Test not found' });
    }
    return res.json({ test: updatedTest, question });
  } catch (err) {
    return res.status(400).json({ message: err.message || 'Failed to update question' });
  }
});

/**
 * DELETE /api/admin/tests/:testId/questions/:questionId
 * Remove a question from a test.
 */
router.delete('/tests/:testId/questions/:questionId', async (req, res) => {
  try {
    await Test.findByIdAndUpdate(req.params.testId, {
      $pull: { questions: req.params.questionId },
    });
    const updatedTest = await recalculateTestMarks(req.params.testId);
    if (!updatedTest) {
      return res.status(404).json({ message: 'Test not found' });
    }
    return res.json({ test: updatedTest });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Failed to remove question' });
  }
});

/**
 * GET /api/admin/tests/:id
 */
router.get('/tests/:id', async (req, res) => {
  try {
    const test = await Test.findById(req.params.id).populate('questions');
    if (!test) {
      return res.status(404).json({ message: 'Test not found' });
    }
    return res.json({ test });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to fetch test', error: err.message });
  }
});

/**
 * POST /api/admin/tests
 */
router.post('/tests', async (req, res) => {
  try {
    const questionIds = Array.isArray(req.body.questions) ? req.body.questions : [];
    let totalMarks = Number(req.body.totalMarks);
    if (!totalMarks && questionIds.length > 0) {
      const qs = await Question.find({ _id: { $in: questionIds } }, 'marks');
      totalMarks = qs.reduce((sum, q) => sum + (q.marks || 4), 0);
    }

    const test = await Test.create({
      ...req.body,
      totalMarks: Math.max(totalMarks || 1, 1),
      createdBy: req.user._id,
    });
    return res.status(201).json({ test });
  } catch (err) {
    return res.status(400).json({ message: 'Failed to create test', error: err.message });
  }
});

/**
 * PUT /api/admin/tests/:id
 */
router.put('/tests/:id', async (req, res) => {
  try {
    const updates = { ...req.body };

    if (Array.isArray(updates.questions) && updates.totalMarks === undefined) {
      const qs = await Question.find({ _id: { $in: updates.questions } }, 'marks');
      const computed = qs.reduce((sum, q) => sum + (q.marks || 4), 0);
      updates.totalMarks = Math.max(computed, 1);
    }

    const test = await Test.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    }).populate('questions');

    if (!test) {
      return res.status(404).json({ message: 'Test not found' });
    }
    return res.json({ test });
  } catch (err) {
    return res.status(400).json({ message: 'Failed to update test', error: err.message });
  }
});

/**
 * DELETE /api/admin/tests/:testId
 * Permanently deletes a Test and all its TestAttempt records, keeping questions in the Question Bank.
 */
router.delete('/tests/:testId', async (req, res) => {
  try {
    const test = await Test.findByIdAndDelete(req.params.testId);
    if (!test) {
      return res.status(404).json({ message: 'Test not found' });
    }
    const deletedAttempts = await TestAttempt.deleteMany({ testId: test._id });
    await TestSeries.updateMany({}, { $pull: { testIds: test._id } });
    return res.json({
      message: 'Test permanently deleted',
      deletedTestId: test._id,
      deletedAttemptsCount: deletedAttempts.deletedCount || 0,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to delete test', error: err.message });
  }
});

/**
 * DELETE /api/admin/tests/:id
 */
router.delete('/tests/:id', async (req, res) => {
  try {
    const deleted = await Test.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Test not found' });
    }
    return res.json({ message: 'Test deleted' });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to delete test', error: err.message });
  }
});

function escapeCsv(value) {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * POST /api/admin/attempts/recalculate-scores
 * Recalculates score, accuracy, and subjectBreakdown for all submitted TestAttempt records.
 */
router.post('/attempts/recalculate-scores', async (_req, res) => {
  try {
    const { evaluateResponse } = require('./student');

    // Backfill partialMarking: true on existing MultiCorrect/MCQ_MULTI questions that had the old schema default (false)
    const questionUpdate = await Question.updateMany(
      {
        questionType: { $in: ['MultiCorrect', 'MCQ_MULTI'] },
        partialMarking: { $ne: true },
        partialMarkingRule: { $nin: ['none', 'disabled', 'NO_PARTIAL'] },
      },
      { $set: { partialMarking: true } }
    );

    const submitted = await TestAttempt.find({ status: 'submitted' });
    let updatedCount = 0;

    for (const attempt of submitted) {
      const test = await Test.findById(attempt.testId).populate('questions');
      if (!test) continue;

      const answerMap = new Map(
        attempt.answers.map((a) => [String(a.questionId), a])
      );
      let totalScore = 0;
      let attemptedCount = 0;
      let correctCount = 0;
      const subjectBreakdown = {};

      for (const q of test.questions || []) {
        const ans = answerMap.get(String(q._id));
        const ev = evaluateResponse(q, ans?.response);
        totalScore += ev.delta;
        if (ev.attempted) attemptedCount += 1;
        if (ev.isCorrect) correctCount += 1;

        const subj = q.subject || 'General';
        if (!subjectBreakdown[subj]) {
          subjectBreakdown[subj] = {
            total: 0,
            attempted: 0,
            correct: 0,
            incorrect: 0,
            score: 0,
            maxMarks: 0,
          };
        }
        subjectBreakdown[subj].total += 1;
        subjectBreakdown[subj].maxMarks += q.marks ?? 4;
        subjectBreakdown[subj].score += ev.delta;
        if (ev.attempted) {
          subjectBreakdown[subj].attempted += 1;
          if (ev.isCorrect) subjectBreakdown[subj].correct += 1;
          else if (!ev.isPartial) subjectBreakdown[subj].incorrect += 1;
        }
      }

      const accuracy =
        attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0;

      if (
        attempt.score !== totalScore ||
        attempt.accuracy !== accuracy ||
        JSON.stringify(attempt.subjectBreakdown) !== JSON.stringify(subjectBreakdown)
      ) {
        attempt.score = totalScore;
        attempt.accuracy = accuracy;
        attempt.subjectBreakdown = subjectBreakdown;
        await attempt.save();
        updatedCount += 1;
      }
    }

    return res.json({
      questionsBackfilled: questionUpdate.modifiedCount || 0,
      totalSubmitted: submitted.length,
      updatedCount,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to recalculate scores', error: err.message });
  }
});

/**
 * GET /api/admin/tests/:testId/results
 * Supports ?format=csv for CSV export.
 */
router.get('/tests/:testId/results', async (req, res) => {
  try {
    const test = await Test.findById(req.params.testId);
    if (!test) {
      return res.status(404).json({ message: 'Test not found' });
    }

    const attempts = await TestAttempt.find({
      testId: test._id,
      status: 'submitted',
      $or: [{ isOfficialAttempt: true }, { isOfficialAttempt: { $exists: false } }],
    })
      .sort({ score: -1, accuracy: -1, submittedAt: 1 })
      .populate('studentId', 'name email targetExam');

    if (req.query.format === 'csv') {
      const titleRow = ['Spectrum Career Institute, Giridih — Spectrum CBT', test.title, test.exam];
      const header = ['Rank', 'Student Name', 'Email', 'Target Exam', 'Status', 'Score', 'Accuracy (%)', 'Tab Warnings', 'Submitted At'];
      const rows = attempts.map((a, idx) => [
        idx + 1,
        a.studentId?.name || 'Unknown',
        a.studentId?.email || '',
        a.studentId?.targetExam || '',
        a.status,
        a.score,
        a.accuracy,
        a.tabSwitchWarnings,
        a.submittedAt ? new Date(a.submittedAt).toISOString() : '',
      ]);
      const csv = [titleRow, header, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="spectrum-cbt-test-${test._id}-results.csv"`);
      return res.send(csv);
    }

    return res.json({ test, results: attempts });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load test results', error: err.message });
  }
});

function detectPaperMetadataFromFilename(filename = '') {
  const base = String(filename).replace(/\.(json|csv)$/i, '').replace(/[_-]+/g, ' ').trim();
  let exam = 'JEE_MAIN';
  if (/neet/i.test(base)) exam = 'NEET';
  else if (/adv(anced)?/i.test(base)) exam = 'JEE_ADVANCED';

  let testType = 'FULL_MOCK';
  if (/pyq|previous/i.test(base)) testType = 'PYQ';
  else if (/chapter/i.test(base)) testType = 'CHAPTER_TEST';
  else if (/part/i.test(base)) testType = 'PART_TEST';

  const yearMatch = base.match(/\b(20\d{2})\b/);
  const year = yearMatch ? Number(yearMatch[1]) : undefined;

  const shiftMatch = base.match(/(shift\s*\d+|jan\s*\d+|feb\s*\d+|apr\s*\d+|paper\s*\d+)/i);
  const shift = shiftMatch ? shiftMatch[0] : '';

  return {
    title: base || 'Imported Test Paper',
    exam,
    testType,
    year,
    shift,
  };
}

function parseCsvLineServer(line) {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseCsvTextToQuestions(csvText) {
  const lines = String(csvText || '').replace(/\r\n/g, '\n').split('\n').filter((l) => l.trim());
  if (lines.length < 2) return [];
  const headers = parseCsvLineServer(lines[0]).map((h) => h.toLowerCase());
  const idx = (name) => headers.indexOf(name.toLowerCase());
  const rows = [];

  for (let r = 1; r < lines.length; r += 1) {
    const cols = parseCsvLineServer(lines[r]);
    const get = (name) => {
      const i = idx(name);
      return i >= 0 ? cols[i] ?? '' : '';
    };
    const questionType = (get('questionType') || 'MCQ_SINGLE').toUpperCase();
    const options =
      questionType === 'NUMERICAL'
        ? []
        : [get('optionA'), get('optionB'), get('optionC'), get('optionD')].filter((v) => v !== '');
    rows.push({
      subject: get('subject') || 'Physics',
      chapter: get('chapter') || 'PYQ',
      questionType,
      questionText: get('questionText'),
      options,
      correctAnswer: get('correctAnswer'),
      solution: get('solution'),
      difficulty: (get('difficulty') || 'medium').toLowerCase(),
      marks: get('marks') ? Number(get('marks')) : 4,
      negativeMarks: get('negativeMarks') ? Number(get('negativeMarks')) : 1,
    });
  }
  return rows;
}

function normalizeImportedQuestionType(rawType, hasOptions) {
  const upper = String(rawType || '').trim().toUpperCase();
  if (['NUMERICAL', 'NVQ', 'INTEGER', 'NUMERIC', 'NAT'].includes(upper)) return 'NUMERICAL';
  if (['MULTICORRECT', 'MULTI_CORRECT', 'MULTI-CORRECT'].includes(upper)) return 'MultiCorrect';
  if (['MCQ_MULTI', 'MULTI', 'MSQ', 'MULTIPLE_CORRECT', 'ONE OR MORE THAN ONE'].includes(upper)) {
    return 'MultiCorrect';
  }
  if (['MCQ_SINGLE', 'MCQ', 'SCQ', 'SINGLE', 'SINGLE_CORRECT', 'OBJECTIVE'].includes(upper)) {
    return 'MCQ_SINGLE';
  }
  return hasOptions ? 'MCQ_SINGLE' : 'NUMERICAL';
}

function optionValueToText(opt) {
  if (opt === undefined || opt === null) return '';
  if (typeof opt === 'object') {
    return String(opt.text ?? opt.option ?? opt.value ?? opt.label ?? opt.en ?? '').trim();
  }
  return String(opt).trim();
}

function extractOptionsArray(raw) {
  const candidateList = Array.isArray(raw?.options)
    ? raw.options
    : Array.isArray(raw?.choices)
      ? raw.choices
      : null;

  if (candidateList) {
    return candidateList.map(optionValueToText).filter((v) => v !== '');
  }

  if (raw?.options && typeof raw.options === 'object') {
    const byLetters = ['A', 'B', 'C', 'D']
      .map((k) => raw.options[k] ?? raw.options[k.toLowerCase()])
      .map(optionValueToText)
      .filter((v) => v !== '');
    if (byLetters.length >= 2) return byLetters;

    const byNumbers = ['1', '2', '3', '4']
      .map((k) => raw.options[k])
      .map(optionValueToText)
      .filter((v) => v !== '');
    if (byNumbers.length >= 2) return byNumbers;
  }

  const keySets = [
    [raw?.optionA, raw?.optionB, raw?.optionC, raw?.optionD],
    [raw?.option1, raw?.option2, raw?.option3, raw?.option4],
    [raw?.option_a, raw?.option_b, raw?.option_c, raw?.option_d],
    [raw?.a, raw?.b, raw?.c, raw?.d],
  ];
  for (const set of keySets) {
    const mapped = set.map(optionValueToText).filter((v) => v !== '');
    if (mapped.length >= 2) return mapped;
  }
  return [];
}

function extractQuestionText(raw) {
  const qVal =
    raw?.questionText ??
    raw?.question ??
    raw?.text ??
    raw?.question_text ??
    raw?.prompt ??
    raw?.q;
  if (qVal && typeof qVal === 'object') {
    return String(qVal.text ?? qVal.en ?? qVal.statement ?? '').trim();
  }
  return String(qVal ?? '').trim();
}

function normalizeSingleCorrectLetter(rawAnswer, options) {
  if (rawAnswer === undefined || rawAnswer === null) return '';
  const cleaned = String(rawAnswer)
    .trim()
    .toUpperCase()
    .replace(/^(OPTION|ANSWER|ANS|CORRECT)\s*[:\-]?\s*/i, '')
    .replace(/[()[\].:\s]/g, '');

  if (['A', 'B', 'C', 'D'].includes(cleaned)) return cleaned;
  const digitMap = { '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
  if (digitMap[cleaned]) return digitMap[cleaned];

  // Fallback: match against option text if full answer text was provided
  const rawLower = String(rawAnswer).trim().toLowerCase();
  const optIdx = options.findIndex((o) => o.toLowerCase() === rawLower);
  if (optIdx >= 0 && optIdx < 4) {
    return ['A', 'B', 'C', 'D'][optIdx];
  }
  return '';
}

async function importSinglePyqPaper({ paper, userId, defaultStatus = 'draft' }) {
  const {
    title,
    exam = 'JEE_MAIN',
    testType: rawTestType = 'FULL_MOCK',
    year,
    shift = '',
    chapter: defaultChapter = '',
    category: paperCategory = '',
    isPYQ: paperIsPYQ,
    source: paperSource = '',
    durationMinutes = 180,
    totalMarks,
    startTime,
    endTime,
    status = defaultStatus,
    questions: rawQuestions,
    sections,
  } = paper || {};

  let questions = Array.isArray(rawQuestions) ? rawQuestions : [];
  if (questions.length === 0 && Array.isArray(sections)) {
    questions = sections.flatMap((sec) =>
      (Array.isArray(sec?.questions) ? sec.questions : []).map((q) => ({
        subject: sec.subject || q.subject,
        section: q.section ?? sec.section ?? '',
        sectionName: q.sectionName ?? sec.sectionName ?? sec.name ?? '',
        marks: q.marks ?? sec.marks,
        negativeMarks: q.negativeMarks ?? sec.negativeMarks,
        partialMarking: q.partialMarking ?? sec.partialMarking,
        partialMarkingRule: q.partialMarkingRule ?? sec.partialMarkingRule,
        ...q,
      }))
    );
  }

  const testType = ['FULL_MOCK', 'PART_TEST', 'CHAPTER_TEST', 'PYQ'].includes(rawTestType)
    ? rawTestType
    : 'FULL_MOCK';
  const resolvedIsPyq =
    Boolean(paperIsPYQ) ||
    String(paperCategory).trim().toUpperCase() === 'PYQ' ||
    testType === 'PYQ';
  const resolvedPaperCategory =
    String(paperCategory || '').trim() || (resolvedIsPyq ? 'PYQ' : testType);
  const resolvedPaperSource = String(paperSource || '').trim();

  if (!title || !String(title).trim()) {
    throw new Error('Paper title is required');
  }
  if (!['JEE_MAIN', 'JEE_ADVANCED', 'NEET'].includes(exam)) {
    throw new Error(`Invalid exam type: ${exam}`);
  }
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error('Questions array must not be empty');
  }

  const validDocs = [];
  const errors = [];

  questions.forEach((raw, idx) => {
    const qNum = idx + 1;
    const questionText = extractQuestionText(raw);
    if (!questionText) {
      errors.push({ index: qNum, reason: 'Missing questionText' });
      return;
    }

    const options = extractOptionsArray(raw);
    const questionType = normalizeImportedQuestionType(raw?.questionType || raw?.type, options.length > 0);

    if (questionType !== 'NUMERICAL' && options.length < 2) {
      errors.push({ index: qNum, reason: 'MCQ questions must include at least 2 options' });
      return;
    }

    let correctAnswer =
      raw?.correctAnswer ??
      raw?.answer ??
      raw?.correct_answer ??
      raw?.ans ??
      raw?.correctOption ??
      raw?.correct_option ??
      raw?.rightAnswer ??
      raw?.correct;
    if (questionType === 'NUMERICAL') {
      const cleanedNum = String(correctAnswer ?? '').trim();
      const num = Number(cleanedNum);
      if (cleanedNum === '' || !Number.isFinite(num)) {
        errors.push({ index: qNum, reason: `Invalid numeric correctAnswer: "${correctAnswer}"` });
        return;
      }
      correctAnswer = num;
    } else if (questionType === 'MCQ_MULTI' || questionType === 'MultiCorrect') {
      const arr = [
        ...new Set(
          (Array.isArray(correctAnswer)
            ? correctAnswer
            : String(correctAnswer || '').split(',')
          )
            .map((s) => normalizeSingleCorrectLetter(s, options))
            .filter(Boolean)
        ),
      ].sort();
      if (!arr.length) {
        errors.push({ index: qNum, reason: `Missing correctAnswer for ${questionType}` });
        return;
      }
      correctAnswer = arr;
    } else {
      const letter = normalizeSingleCorrectLetter(correctAnswer, options);
      if (!['A', 'B', 'C', 'D'].includes(letter)) {
        errors.push({
          index: qNum,
          reason: `Invalid MCQ correctAnswer "${correctAnswer}" (expected A, B, C, or D)`,
        });
        return;
      }
      correctAnswer = letter;
    }

    const resolvedSubject = normalizeSubjectName(raw.subject || raw.section || 'Physics');
    const resolvedChapter = detectStandardChapter({
      subject: resolvedSubject,
      chapter: raw.chapter || defaultChapter,
      questionText: `${questionText} ${options.join(' ')}`,
      conceptTag: raw.conceptTag || '',
    });

    const rawMarks = raw.marks ?? raw.positiveMarks;
    const resolvedMarks =
      rawMarks !== undefined &&
      rawMarks !== null &&
      rawMarks !== '' &&
      Number.isFinite(Number(rawMarks))
        ? Number(rawMarks)
        : 4;

    const rawNeg = raw.negativeMarks ?? raw.negative;
    const resolvedNegativeMarks =
      rawNeg !== undefined &&
      rawNeg !== null &&
      rawNeg !== '' &&
      Number.isFinite(Number(rawNeg))
        ? Math.abs(Number(rawNeg))
        : 1;

    validDocs.push({
      exam,
      subject: resolvedSubject,
      chapter: resolvedChapter,
      section: String(raw.section || '').trim(),
      sectionName: String(raw.sectionName || '').trim(),
      conceptTag: String(raw.conceptTag || '').trim(),
      difficulty: ['easy', 'medium', 'hard'].includes(String(raw.difficulty || '').toLowerCase())
        ? String(raw.difficulty).toLowerCase()
        : 'medium',
      questionType,
      questionText,
      questionImageUrl: String(raw.questionImageUrl || ''),
      options: questionType === 'NUMERICAL' ? [] : options.slice(0, 4),
      optionImages:
        questionType === 'NUMERICAL'
          ? []
          : Array.isArray(raw.optionImages)
            ? raw.optionImages.slice(0, 4).map((u) => String(u || ''))
            : ['', '', '', ''],
      correctAnswer,
      solution: String(raw.solution || raw.explanation || raw.sol || '').trim(),
      solutionImageUrl: String(raw.solutionImageUrl || ''),
      marks: resolvedMarks,
      negativeMarks: resolvedNegativeMarks,
      partialMarking:
        raw.partialMarking !== undefined
          ? Boolean(raw.partialMarking)
          : questionType === 'MultiCorrect' || questionType === 'MCQ_MULTI',
      partialMarkingRule: String(raw.partialMarkingRule || '').trim(),
      category: String(raw.category || resolvedPaperCategory || '').trim(),
      isPYQ: raw.isPYQ !== undefined ? Boolean(raw.isPYQ) : resolvedIsPyq,
      source: String(raw.source || resolvedPaperSource || '').trim(),
      isAiGenerated: false,
      createdBy: userId,
    });
  });

  if (errors.length > 0) {
    console.warn(`JSON import warnings for "${title}":`, JSON.stringify(errors));
  }

  if (!validDocs.length) {
    const err = new Error('No valid questions found to import');
    err.summary = {
      totalReceived: questions.length,
      insertedCount: 0,
      skippedCount: errors.length,
      skippedReasons: errors,
      errors,
    };
    throw err;
  }

  const insertedDocs = await Question.insertMany(validDocs, { ordered: false });
  const computedMarks = insertedDocs.reduce((sum, q) => sum + (q.marks || 4), 0);
  const finalTotalMarks =
    Number.isFinite(Number(totalMarks)) && Number(totalMarks) > 0
      ? Number(totalMarks)
      : Math.max(computedMarks, 1);

  const test = await Test.create({
    title: String(title).trim(),
    exam,
    testType,
    category: resolvedPaperCategory,
    isPYQ: resolvedIsPyq,
    ...(resolvedPaperSource ? { source: resolvedPaperSource } : {}),
    ...(testType === 'PYQ' && year ? { year: Number(year) } : {}),
    ...(testType === 'PYQ' && shift ? { shift: String(shift).trim() } : {}),
    ...(startTime ? { startTime: new Date(startTime) } : {}),
    ...(endTime ? { endTime: new Date(endTime) } : {}),
    durationMinutes: Math.max(Number(durationMinutes) || 180, 5),
    totalMarks: finalTotalMarks,
    questions: insertedDocs.map((q) => q._id),
    status: ['draft', 'published'].includes(status) ? status : 'draft',
    showResultImmediately: true,
    createdBy: userId,
  });

  return {
    test,
    testId: test._id,
    summary: {
      totalReceived: questions.length,
      insertedCount: insertedDocs.length,
      skippedCount: errors.length,
      skippedReasons: errors,
      errors,
    },
  };
}

/**
 * POST /api/admin/pyq/bulk-import
 * Bulk-import a single complete PYQ paper.
 */
router.post('/pyq/bulk-import', async (req, res) => {
  try {
    const result = await importSinglePyqPaper({
      paper: req.body,
      userId: req.user._id,
      defaultStatus: req.body.status || 'draft',
    });
    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.summary ? 422 : 400).json({
      message: err.message || 'Bulk PYQ import failed',
      ...(err.summary ? { summary: err.summary } : {}),
    });
  }
});

/**
 * POST /api/admin/pyq/batch-import
 * Accepts either JSON { papers: [...], status } OR multipart/form-data multiple JSON/CSV files.
 */
async function handleBatchImport(req, res) {
  try {
    const defaultStatus = req.body?.status === 'published' ? 'published' : 'draft';
    const papersToProcess = [];

    if (Array.isArray(req.files) && req.files.length > 0) {
      for (const file of req.files) {
        const meta = detectPaperMetadataFromFilename(file.originalname);
        const rawText = file.buffer.toString('utf8');
        try {
          if (file.originalname.toLowerCase().endsWith('.csv')) {
            const qs = parseCsvTextToQuestions(rawText);
            papersToProcess.push({
              ...meta,
              questions: qs,
              sourceName: file.originalname,
            });
          } else {
            const parsed = JSON.parse(rawText);
            if (Array.isArray(parsed)) {
              papersToProcess.push({
                ...meta,
                questions: parsed,
                sourceName: file.originalname,
              });
            } else if (Array.isArray(parsed?.papers)) {
              parsed.papers.forEach((p, idx) => {
                papersToProcess.push({
                  ...meta,
                  ...p,
                  sourceName: `${file.originalname} (#${idx + 1})`,
                });
              });
            } else {
              papersToProcess.push({
                ...meta,
                ...parsed,
                sourceName: file.originalname,
              });
            }
          }
        } catch (parseErr) {
          papersToProcess.push({
            sourceName: file.originalname,
            parseError: parseErr.message || 'Invalid JSON/CSV file',
          });
        }
      }
    } else if (Array.isArray(req.body?.papers)) {
      req.body.papers.forEach((p, idx) => {
        papersToProcess.push({
          ...p,
          sourceName: p.title || `Paper #${idx + 1}`,
        });
      });
    } else if (Array.isArray(req.body?.questions)) {
      papersToProcess.push({
        ...req.body,
        sourceName: req.body.title || 'Imported Paper',
      });
    } else {
      return res.status(400).json({ message: 'Provide papers/questions or upload JSON/CSV files' });
    }

    const created = [];
    const failed = [];
    let totalQuestionsInserted = 0;

    for (const item of papersToProcess) {
      if (item.parseError) {
        failed.push({ name: item.sourceName, reason: item.parseError });
        continue;
      }
      try {
        const resItem = await importSinglePyqPaper({
          paper: item,
          userId: req.user._id,
          defaultStatus,
        });
        totalQuestionsInserted += resItem.summary.insertedCount;
        created.push({
          name: item.sourceName,
          testId: resItem.testId,
          title: resItem.test.title,
          exam: resItem.test.exam,
          testType: resItem.test.testType,
          year: resItem.test.year,
          status: resItem.test.status,
          insertedCount: resItem.summary.insertedCount,
          skippedCount: resItem.summary.skippedCount,
          skippedReasons: resItem.summary.skippedReasons,
        });
      } catch (err) {
        failed.push({
          name: item.sourceName,
          reason: err.message || 'Import failed',
          skippedReasons: Array.isArray(err.summary?.skippedReasons)
            ? err.summary.skippedReasons.slice(0, 5)
            : [],
        });
      }
    }

    return res.status(201).json({
      summary: {
        totalPapers: papersToProcess.length,
        papersCreated: created.length,
        totalQuestionsInserted,
        failedCount: failed.length,
      },
      created,
      failed,
    });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Batch JSON import failed' });
  }
}

router.post('/pyq/batch-import', upload.array('files', 50), handleBatchImport);
router.post('/tests/import-json', upload.array('files', 50), handleBatchImport);

// ---------------------------------------------------------------------------
// Test Series (Playlist) Management
// ---------------------------------------------------------------------------

const SERIES_TEST_FIELDS =
  'title exam testType year shift durationMinutes totalMarks status startTime endTime questions';

function populateSeriesQuery(query) {
  return query
    .populate('testIds', SERIES_TEST_FIELDS)
    .populate('enrolledUsers', 'name email targetExam');
}

/**
 * GET /api/admin/test-series
 * Auto-groups unassigned tests on first load and returns all playlists.
 */
router.get('/test-series', async (_req, res) => {
  try {
    await syncDefaultTestSeries({ onlyIfEmpty: true });
    const series = await populateSeriesQuery(TestSeries.find().sort({ createdAt: 1 }));
    return res.json({ series });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load test series', error: err.message });
  }
});

/**
 * POST /api/admin/test-series/auto-group
 * Groups any currently unassigned tests into default playlists.
 */
router.post('/test-series/auto-group', async (_req, res) => {
  try {
    const result = await syncDefaultTestSeries({ onlyIfEmpty: false });
    const series = await populateSeriesQuery(TestSeries.find().sort({ createdAt: 1 }));
    return res.json({ ...result, series });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to auto-group tests', error: err.message });
  }
});

/**
 * POST /api/admin/test-series
 */
router.post('/test-series', async (req, res) => {
  try {
    const {
      title,
      exam,
      seriesType,
      description,
      testIds,
      isPublished,
      accessType,
      price,
      originalPrice,
      thumbnailUrl,
    } = req.body;
    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Playlist title is required' });
    }
    if (thumbnailUrl && String(thumbnailUrl).trim().startsWith('data:')) {
      return res.status(400).json({ message: 'Base64 thumbnails are not allowed. Upload to Cloudinary first.' });
    }
    const normalizedExam = ['JEE_MAIN', 'JEE_ADVANCED', 'NEET'].includes(exam)
      ? exam
      : 'JEE_MAIN';
    const normalizedType = ['FULL_LENGTH', 'PYQ', 'CUSTOM'].includes(seriesType)
      ? seriesType
      : 'FULL_LENGTH';
    const normalizedAccess = accessType === 'PAID' ? 'PAID' : 'FREE';

    const created = await TestSeries.create({
      title: String(title).trim(),
      exam: normalizedExam,
      seriesType: normalizedType,
      description: String(description || '').trim(),
      testIds: Array.isArray(testIds) ? testIds : [],
      isPublished: isPublished !== undefined ? Boolean(isPublished) : true,
      accessType: normalizedAccess,
      price: normalizedAccess === 'PAID' ? Math.max(0, Number(price) || 0) : 0,
      originalPrice: normalizedAccess === 'PAID' ? Math.max(0, Number(originalPrice) || 0) : 0,
      thumbnailUrl: String(thumbnailUrl || '').trim(),
      createdBy: req.user._id,
    });

    const exclusivity = await enforceSeriesExclusivity(created);
    const populated = await populateSeriesQuery(TestSeries.findById(created._id));
    return res.status(201).json({ series: populated, ...exclusivity });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to create playlist', error: err.message });
  }
});

/**
 * PUT /api/admin/test-series/:seriesId
 */
router.put('/test-series/:seriesId', async (req, res) => {
  try {
    const {
      title,
      exam,
      seriesType,
      description,
      testIds,
      isPublished,
      accessType,
      price,
      originalPrice,
      thumbnailUrl,
    } = req.body;
    if (thumbnailUrl && String(thumbnailUrl).trim().startsWith('data:')) {
      return res.status(400).json({ message: 'Base64 thumbnails are not allowed. Upload to Cloudinary first.' });
    }
    const updates = {};
    if (title !== undefined) updates.title = String(title).trim();
    if (['JEE_MAIN', 'JEE_ADVANCED', 'NEET'].includes(exam)) updates.exam = exam;
    if (['FULL_LENGTH', 'PYQ', 'CUSTOM'].includes(seriesType)) updates.seriesType = seriesType;
    if (description !== undefined) updates.description = String(description).trim();
    if (Array.isArray(testIds)) updates.testIds = testIds;
    if (isPublished !== undefined) updates.isPublished = Boolean(isPublished);
    if (accessType === 'FREE' || accessType === 'PAID') {
      updates.accessType = accessType;
      if (accessType === 'FREE') {
        updates.price = 0;
        updates.originalPrice = 0;
      }
    }
    if (price !== undefined && updates.accessType !== 'FREE') {
      updates.price = Math.max(0, Number(price) || 0);
    }
    if (originalPrice !== undefined && updates.accessType !== 'FREE') {
      updates.originalPrice = Math.max(0, Number(originalPrice) || 0);
    }
    if (thumbnailUrl !== undefined) {
      updates.thumbnailUrl = String(thumbnailUrl || '').trim();
    }

    const updatedDoc = await TestSeries.findByIdAndUpdate(
      req.params.seriesId,
      { $set: updates },
      { new: true }
    );

    if (!updatedDoc) {
      return res.status(404).json({ message: 'Playlist not found' });
    }

    const exclusivity = await enforceSeriesExclusivity(updatedDoc);
    const updated = await populateSeriesQuery(TestSeries.findById(updatedDoc._id));
    return res.json({ series: updated, ...exclusivity });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to update playlist', error: err.message });
  }
});

/**
 * POST /api/admin/test-series/:seriesId/enroll
 * Manually grant access to a student by email or userId.
 */
router.post('/test-series/:seriesId/enroll', async (req, res) => {
  try {
    const { email, userId } = req.body;
    let targetUser = null;
    if (userId) {
      targetUser = await User.findById(userId).select('name email targetExam');
    } else if (email && String(email).trim()) {
      targetUser = await User.findOne({
        email: String(email).trim().toLowerCase(),
      }).select('name email targetExam');
    }

    if (!targetUser) {
      return res.status(404).json({ message: 'Student account not found with that email or ID' });
    }

    const series = await TestSeries.findById(req.params.seriesId);
    if (!series) {
      return res.status(404).json({ message: 'Playlist not found' });
    }

    await Enrollment.findOneAndUpdate(
      { userId: targetUser._id, seriesId: series._id },
      {
        $set: {
          paymentStatus: 'ADMIN_GRANTED',
          accessGrantedBy: req.user._id,
          enrolledAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );

    const updated = await populateSeriesQuery(
      TestSeries.findByIdAndUpdate(
        series._id,
        { $addToSet: { enrolledUsers: targetUser._id } },
        { new: true }
      )
    );

    return res.json({ series: updated, grantedUser: targetUser });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to grant access', error: err.message });
  }
});

/**
 * DELETE /api/admin/test-series/:seriesId/enroll/:userId
 * Revoke a student's access to a playlist.
 */
router.delete('/test-series/:seriesId/enroll/:userId', async (req, res) => {
  try {
    await Enrollment.deleteOne({
      userId: req.params.userId,
      seriesId: req.params.seriesId,
    });

    const updated = await populateSeriesQuery(
      TestSeries.findByIdAndUpdate(
        req.params.seriesId,
        { $pull: { enrolledUsers: req.params.userId } },
        { new: true }
      )
    );

    if (!updated) {
      return res.status(404).json({ message: 'Playlist not found' });
    }
    return res.json({ series: updated });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to revoke access', error: err.message });
  }
});

/**
 * DELETE /api/admin/test-series/:seriesId
 */
router.delete('/test-series/:seriesId', async (req, res) => {
  try {
    const deleted = await TestSeries.findByIdAndDelete(req.params.seriesId);
    if (!deleted) {
      return res.status(404).json({ message: 'Playlist not found' });
    }
    await Enrollment.deleteMany({ seriesId: deleted._id });
    return res.json({ message: 'Playlist deleted', deletedId: deleted._id });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to delete playlist', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Payments & Enrollment Verification
// ---------------------------------------------------------------------------

/**
 * GET /api/admin/payments
 * Lists payment orders (optionally filtered by ?status=PENDING|APPROVED|REJECTED|PAID)
 */
router.get('/payments', async (req, res) => {
  try {
    const filter = {};
    if (
      req.query.status &&
      ['PENDING', 'APPROVED', 'REJECTED', 'PAID', 'FAILED', 'CANCELLED'].includes(req.query.status)
    ) {
      filter.status = req.query.status;
    }

    const [orders, settings, pendingCount] = await Promise.all([
      PaymentOrder.find(filter)
        .sort({ createdAt: -1 })
        .populate('userId', 'name email targetExam')
        .populate('seriesId', 'title exam price'),
      SiteSettings.findOne({ key: 'payment_config' }),
      PaymentOrder.countDocuments({ status: 'PENDING' }),
    ]);

    return res.json({
      orders,
      pendingCount,
      config: {
        upiId: settings?.upiId || process.env.UPI_ID || '',
        upiName:
          settings?.upiName ||
          process.env.UPI_NAME ||
          'Spectrum Career Institute, Giridih',
        upiQrUrl: settings?.upiQrUrl || process.env.UPI_QR_URL || '',
      },
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load payments', error: err.message });
  }
});

/**
 * PUT /api/admin/payments/config
 * Saves UPI ID, UPI Name, and QR Code URL (Cloudinary).
 */
router.put('/payments/config', async (req, res) => {
  try {
    const { upiId, upiName, upiQrUrl } = req.body;
    if (upiQrUrl && String(upiQrUrl).trim().startsWith('data:')) {
      return res.status(400).json({ message: 'Base64 QR images are not allowed. Upload to Cloudinary.' });
    }

    const updated = await SiteSettings.findOneAndUpdate(
      { key: 'payment_config' },
      {
        $set: {
          upiId: String(upiId || '').trim(),
          upiName: String(upiName || 'Spectrum Career Institute, Giridih').trim(),
          upiQrUrl: String(upiQrUrl || '').trim(),
        },
      },
      { upsert: true, new: true }
    );

    return res.json({ config: updated });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to save payment config', error: err.message });
  }
});

/**
 * POST /api/admin/payments/:orderId/approve
 */
router.post('/payments/:orderId/approve', async (req, res) => {
  try {
    const order = await PaymentOrder.findById(req.params.orderId);
    if (!order) {
      return res.status(404).json({ message: 'Payment order not found' });
    }

    order.status = 'APPROVED';
    order.verifiedBy = req.user._id;
    order.verifiedAt = new Date();
    order.rejectionReason = '';
    await order.save();

    await Enrollment.findOneAndUpdate(
      { userId: order.userId, seriesId: order.seriesId },
      {
        $set: {
          paymentStatus: 'PAID',
          accessGrantedBy: req.user._id,
          enrolledAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );

    await TestSeries.updateOne(
      { _id: order.seriesId },
      { $addToSet: { enrolledUsers: order.userId } }
    );

    const populated = await PaymentOrder.findById(order._id)
      .populate('userId', 'name email targetExam')
      .populate('seriesId', 'title exam price');

    return res.json({ order: populated });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to approve payment', error: err.message });
  }
});

/**
 * POST /api/admin/payments/:orderId/reject
 */
router.post('/payments/:orderId/reject', async (req, res) => {
  try {
    const order = await PaymentOrder.findById(req.params.orderId);
    if (!order) {
      return res.status(404).json({ message: 'Payment order not found' });
    }

    order.status = 'REJECTED';
    order.rejectionReason = String(req.body?.reason || 'Payment could not be verified').trim();
    order.verifiedBy = req.user._id;
    order.verifiedAt = new Date();
    await order.save();

    const populated = await PaymentOrder.findById(order._id)
      .populate('userId', 'name email targetExam')
      .populate('seriesId', 'title exam price');

    return res.json({ order: populated });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to reject payment', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Custom Practice Builder Config (Admin-editable pricing, offers & limits)
// ---------------------------------------------------------------------------

router.get('/practice/config', async (_req, res) => {
  try {
    let cfg = await PracticeBuilderConfig.findOne({ key: 'default' }).populate('updatedBy', 'name email');
    if (!cfg) {
      cfg = await PracticeBuilderConfig.create({
        key: 'default',
        priceInr: 99,
        dailyTestLimit: 10,
        isEnabled: true,
      });
    }
    const auditLogs = await PricingAuditLog.find()
      .sort({ timestamp: -1 })
      .limit(10)
      .populate('adminId', 'name email')
      .lean();

    return res.json({ config: cfg, auditLogs });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load practice config', error: err.message });
  }
});

async function handleUpdatePracticeConfig(req, res) {
  try {
    const {
      priceInr,
      compareAtPriceInr,
      offerLabel,
      offerEndsAt,
      dailyTestLimit,
      isEnabled,
      reason = '',
    } = req.body;

    let existing = await PracticeBuilderConfig.findOne({ key: 'default' });
    if (!existing) {
      existing = await PracticeBuilderConfig.create({
        key: 'default',
        priceInr: 99,
        dailyTestLimit: 10,
        isEnabled: true,
      });
    }

    const updates = { updatedBy: req.user._id };

    if (priceInr !== undefined) {
      const parsedPrice = Number(priceInr);
      if (!Number.isFinite(parsedPrice) || parsedPrice < 1 || parsedPrice > 50000) {
        return res.status(400).json({ message: 'priceInr must be between ₹1 and ₹50,000' });
      }
      updates.priceInr = Math.round(parsedPrice);
    }

    if (compareAtPriceInr !== undefined) {
      if (compareAtPriceInr === null || compareAtPriceInr === '') {
        updates.compareAtPriceInr = null;
      } else {
        const parsedMrp = Number(compareAtPriceInr);
        if (!Number.isFinite(parsedMrp) || parsedMrp < 1 || parsedMrp > 100000) {
          return res.status(400).json({ message: 'compareAtPriceInr must be between ₹1 and ₹1,00,000' });
        }
        updates.compareAtPriceInr = Math.round(parsedMrp);
      }
    }

    if (offerLabel !== undefined) {
      updates.offerLabel = String(offerLabel || '').trim().slice(0, 40);
    }

    if (offerEndsAt !== undefined) {
      if (!offerEndsAt) {
        updates.offerEndsAt = null;
      } else {
        const rawStr = String(offerEndsAt).trim();
        const dt = /^\d{4}-\d{2}-\d{2}$/.test(rawStr)
          ? new Date(`${rawStr}T23:59:59.999Z`)
          : new Date(rawStr);
        if (Number.isNaN(dt.getTime())) {
          return res.status(400).json({ message: 'Invalid offerEndsAt date' });
        }
        updates.offerEndsAt = dt;
      }
    }

    if (dailyTestLimit !== undefined) {
      const parsedLimit = Number(dailyTestLimit);
      if (!Number.isFinite(parsedLimit) || parsedLimit < 1 || parsedLimit > 50) {
        return res.status(400).json({ message: 'dailyTestLimit must be between 1 and 50' });
      }
      updates.dailyTestLimit = Math.round(parsedLimit);
    }

    if (isEnabled !== undefined) {
      updates.isEnabled = Boolean(isEnabled);
    }

    const updated = await PracticeBuilderConfig.findOneAndUpdate(
      { key: 'default' },
      { $set: updates },
      { upsert: true, new: true }
    ).populate('updatedBy', 'name email');

    const auditTime = new Date();
    const auditReason = String(reason || '').trim();
    await PricingAuditLog.create({
      adminId: req.user._id,
      oldPriceInr: Number(existing.priceInr || 99),
      newPriceInr: Number(updated.priceInr || 99),
      oldCompareAtPriceInr: existing.compareAtPriceInr ?? null,
      newCompareAtPriceInr: updated.compareAtPriceInr ?? null,
      offerLabel: updated.offerLabel || '',
      offerEndsAt: updated.offerEndsAt || null,
      reason: auditReason,
      timestamp: auditTime,
    });
    console.info(
      `[PricingAudit] adminId=${req.user._id} oldPrice=${existing.priceInr} newPrice=${updated.priceInr} offer=${JSON.stringify(updated.offerLabel || '')} timestamp=${auditTime.toISOString()} reason=${JSON.stringify(auditReason)}`
    );

    const auditLogs = await PricingAuditLog.find()
      .sort({ timestamp: -1 })
      .limit(10)
      .populate('adminId', 'name email')
      .lean();

    return res.json({ config: updated, auditLogs });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to update practice config', error: err.message });
  }
}

router.put('/practice/config', handleUpdatePracticeConfig);
router.patch('/practice/config', handleUpdatePracticeConfig);

// ---------------------------------------------------------------------------
// Admin-Controlled Granular Student Entitlements
// ---------------------------------------------------------------------------

/**
 * GET /api/admin/entitlements/catalog
 * Returns paid TestSeries and paid NotePlaylists for optional granular assignment.
 */
router.get('/entitlements/catalog', async (_req, res) => {
  try {
    const [paidSeries, paidNotes] = await Promise.all([
      TestSeries.find({ accessType: 'PAID' })
        .select('_id title exam price')
        .sort({ createdAt: -1 })
        .lean(),
      NotePlaylist.find({ accessType: 'paid' })
        .select('_id title exam subject price')
        .sort({ order: 1, createdAt: -1 })
        .lean(),
    ]);
    return res.json({ paidSeries, paidNotes });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load entitlement catalog', error: err.message });
  }
});

/**
 * GET /api/admin/entitlements/:userId
 * Returns effective entitlements + raw admin grant for a student.
 */
router.get('/entitlements/:userId', async (req, res) => {
  try {
    const student = await User.findOne({ _id: req.params.userId, role: 'student' })
      .select('name email targetExam role createdAt')
      .lean();
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }
    const entitlements = await resolveUserEntitlements(student);
    return res.json({ student, entitlements });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load student entitlements', error: err.message });
  }
});

/**
 * PUT /api/admin/entitlements/:userId
 * Grants or updates granular capabilities for a student.
 */
router.put('/entitlements/:userId', async (req, res) => {
  try {
    const student = await User.findOne({ _id: req.params.userId, role: 'student' })
      .select('name email targetExam role createdAt')
      .lean();
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }

    const {
      customPractice = false,
      paidNotes = false,
      paidNotePlaylistIds = [],
      paidTestSeries = false,
      paidTestSeriesIds = [],
      expiresAt = null,
      notes = '',
    } = req.body;

    let parsedExpiresAt = null;
    if (expiresAt) {
      const dt = new Date(expiresAt);
      if (Number.isNaN(dt.getTime())) {
        return res.status(400).json({ message: 'Invalid expiresAt date' });
      }
      parsedExpiresAt = dt;
    }

    await StudentEntitlement.findOneAndUpdate(
      { userId: student._id },
      {
        $set: {
          customPractice: Boolean(customPractice),
          paidNotes: Boolean(paidNotes),
          paidNotePlaylistIds: Array.isArray(paidNotePlaylistIds) ? paidNotePlaylistIds : [],
          paidTestSeries: Boolean(paidTestSeries),
          paidTestSeriesIds: Array.isArray(paidTestSeriesIds) ? paidTestSeriesIds : [],
          expiresAt: parsedExpiresAt,
          source: 'admin_grant',
          status: 'active',
          notes: String(notes || '').trim(),
          grantedBy: req.user._id,
          grantedAt: new Date(),
          revokedAt: null,
        },
      },
      { upsert: true, new: true }
    );

    const entitlements = await resolveUserEntitlements(student);
    const auditReason = String(req.body.reason || notes || '').trim();
    const auditTime = new Date();
    await EntitlementAuditLog.create({
      adminId: req.user._id,
      targetUserId: student._id,
      action: 'grant',
      reason: auditReason,
      capabilities: {
        customPractice: Boolean(customPractice),
        paidNotes: Boolean(paidNotes) || (Array.isArray(paidNotePlaylistIds) && paidNotePlaylistIds.length > 0),
        paidTestSeries: Boolean(paidTestSeries) || (Array.isArray(paidTestSeriesIds) && paidTestSeriesIds.length > 0),
      },
      expiresAt: parsedExpiresAt,
      timestamp: auditTime,
    });
    console.info(
      `[EntitlementAudit] action=grant adminId=${req.user._id} targetUserId=${student._id} timestamp=${auditTime.toISOString()} reason=${JSON.stringify(auditReason)}`
    );

    return res.json({
      message: `Entitlements saved for ${student.name}`,
      student,
      entitlements,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to save student entitlements', error: err.message });
  }
});

/**
 * POST /api/admin/entitlements/:userId/revoke
 * Revokes Admin-granted entitlements for a student.
 */
router.post('/entitlements/:userId/revoke', async (req, res) => {
  try {
    const student = await User.findOne({ _id: req.params.userId, role: 'student' })
      .select('name email targetExam role createdAt')
      .lean();
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }

    await StudentEntitlement.findOneAndUpdate(
      { userId: student._id },
      {
        $set: {
          customPractice: false,
          paidNotes: false,
          paidNotePlaylistIds: [],
          paidTestSeries: false,
          paidTestSeriesIds: [],
          status: 'revoked',
          revokedAt: new Date(),
          grantedBy: req.user._id,
        },
      },
      { upsert: true, new: true }
    );

    const entitlements = await resolveUserEntitlements(student);
    const auditReason = String(req.body?.reason || '').trim();
    const auditTime = new Date();
    await EntitlementAuditLog.create({
      adminId: req.user._id,
      targetUserId: student._id,
      action: 'revoke',
      reason: auditReason,
      capabilities: {
        customPractice: false,
        paidNotes: false,
        paidTestSeries: false,
      },
      expiresAt: null,
      timestamp: auditTime,
    });
    console.info(
      `[EntitlementAudit] action=revoke adminId=${req.user._id} targetUserId=${student._id} timestamp=${auditTime.toISOString()} reason=${JSON.stringify(auditReason)}`
    );

    return res.json({
      message: `Admin access revoked for ${student.name}`,
      student,
      entitlements,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to revoke student entitlements', error: err.message });
  }
});

module.exports = router;
