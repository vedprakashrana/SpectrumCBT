const express = require('express');
const Question = require('../models/Question');
const Test = require('../models/Test');
const TestAttempt = require('../models/TestAttempt');
const TestSeries = require('../models/TestSeries');
const Enrollment = require('../models/Enrollment');
const NoteEnrollment = require('../models/NoteEnrollment');
const PaymentOrder = require('../models/PaymentOrder');
const { protect, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.use(protect, authorizeRoles('student', 'admin'));

function getStartOfDay() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

async function isUserPremium(user) {
  if (!user) return false;
  if (user.role === 'admin') return true;

  const [paidEnroll, paidNoteEnroll, paidSeries, paidOrder] = await Promise.all([
    Enrollment.exists({
      userId: user._id,
      paymentStatus: { $in: ['PAID', 'ADMIN_GRANTED'] },
    }),
    NoteEnrollment.exists({
      studentId: user._id,
      status: 'enrolled',
      paymentOrderId: { $ne: null },
    }),
    TestSeries.exists({
      accessType: 'PAID',
      enrolledUsers: user._id,
    }),
    PaymentOrder.exists({
      userId: user._id,
      status: { $in: ['PAID', 'APPROVED'] },
    }),
  ]);

  return Boolean(paidEnroll || paidNoteEnroll || paidSeries || paidOrder);
}

function sanitizeQuestionForExam(q) {
  return {
    _id: q._id,
    exam: q.exam,
    subject: q.subject,
    chapter: q.chapter,
    difficulty: q.difficulty,
    questionType: q.questionType,
    questionText: q.questionText,
    questionTextHi: q.questionTextHi || '',
    questionImageUrl: q.questionImageUrl || '',
    options: q.options || [],
    optionImages: q.optionImages || [],
    optionsHi: q.optionsHi || [],
    section: q.section || '',
    sectionName: q.sectionName || '',
    marks: q.marks ?? 4,
    negativeMarks: q.negativeMarks ?? 1,
    partialMarking: Boolean(q.partialMarking),
    partialMarkingRule: q.partialMarkingRule || '',
  };
}

/**
 * GET /api/practice/meta
 * Returns user's Freemium plan status, daily usage, and available subjects/chapters from Question Bank.
 */
router.get('/meta', async (req, res) => {
  try {
    const examFilter = ['JEE_MAIN', 'JEE_ADVANCED', 'NEET'].includes(req.query.exam)
      ? req.query.exam
      : null;

    const todayStart = getStartOfDay();
    const [isPremium, usedToday, chapterAgg, recentPracticeTests] = await Promise.all([
      isUserPremium(req.user),
      Test.countDocuments({
        isCustomPractice: true,
        createdBy: req.user._id,
        createdAt: { $gte: todayStart },
      }),
      Question.aggregate([
        ...(examFilter ? [{ $match: { exam: examFilter } }] : []),
        {
          $group: {
            _id: { subject: '$subject', chapter: '$chapter' },
            count: { $sum: 1 },
          },
        },
        { $sort: { '_id.subject': 1, '_id.chapter': 1 } },
      ]),
      Test.find({ isCustomPractice: true, createdBy: req.user._id })
        .sort({ createdAt: -1 })
        .limit(5)
        .select('_id title exam testType durationMinutes totalMarks questions createdAt')
        .lean(),
    ]);

    const dailyLimit = isPremium ? 10 : 1;
    const maxQuestions = isPremium ? 180 : 15;

    const subjectMap = new Map();
    for (const row of chapterAgg) {
      const subj = row._id?.subject || 'General';
      const chap = row._id?.chapter || 'General';
      if (!subjectMap.has(subj)) {
        subjectMap.set(subj, { subject: subj, totalCount: 0, chapters: [] });
      }
      const entry = subjectMap.get(subj);
      entry.totalCount += row.count;
      entry.chapters.push({ chapter: chap, count: row.count });
    }

    return res.json({
      isPremium,
      dailyLimit,
      usedToday,
      remainingToday: Math.max(0, dailyLimit - usedToday),
      maxQuestions,
      subjects: Array.from(subjectMap.values()),
      recentPracticeTests: recentPracticeTests.map((t) => ({
        _id: t._id,
        title: t.title,
        exam: t.exam,
        testType: t.testType,
        durationMinutes: t.durationMinutes,
        totalMarks: t.totalMarks,
        questionCount: Array.isArray(t.questions) ? t.questions.length : 0,
        createdAt: t.createdAt,
      })),
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load practice metadata', error: err.message });
  }
});

/**
 * POST /api/practice/generate
 * Server-side validated Freemium custom practice test generator.
 * Stores only Question ObjectId references (no duplication) and launches straight into CBT player.
 */
router.post('/generate', async (req, res) => {
  try {
    const {
      exam = 'JEE_MAIN',
      mode = 'chapter', // 'chapter' | 'part' | 'full_mock'
      subjects = [],
      chapters = [],
      difficulty = 'all',
      questionCount = 15,
      pyqOnly = false,
      year = '',
      timerEnabled = true,
      durationMinutes,
    } = req.body;

    if (!['JEE_MAIN', 'JEE_ADVANCED', 'NEET'].includes(exam)) {
      return res.status(400).json({ message: 'Invalid exam selected' });
    }
    if (!['chapter', 'part', 'full_mock'].includes(mode)) {
      return res.status(400).json({ message: 'Invalid practice mode' });
    }

    const isPremium = await isUserPremium(req.user);
    const dailyLimit = isPremium ? 10 : 1;
    const maxQuestions = isPremium ? 180 : 15;

    const todayStart = getStartOfDay();
    const usedToday = await Test.countDocuments({
      isCustomPractice: true,
      createdBy: req.user._id,
      createdAt: { $gte: todayStart },
    });

    if (usedToday >= dailyLimit) {
      return res.status(403).json({
        upgradeRequired: true,
        code: 'DAILY_LIMIT_REACHED',
        message: isPremium
          ? `You have reached today's safety cap of ${dailyLimit} custom practice tests.`
          : 'Free plan allows 1 custom Chapter-wise test per day. Upgrade to a paid Test Series or Notes playlist to unlock 10 tests/day.',
      });
    }

    if (!isPremium && mode !== 'chapter') {
      return res.status(403).json({
        upgradeRequired: true,
        code: 'MODE_LOCKED',
        message:
          'Part-wise and Custom Full Mock modes are available for Premium users. Unlock any paid Test Series or Notes playlist.',
      });
    }

    const requestedCount = Math.max(1, Math.min(180, Number(questionCount) || 15));
    if (!isPremium && requestedCount > maxQuestions) {
      return res.status(403).json({
        upgradeRequired: true,
        code: 'QUESTION_LIMIT',
        message: 'Free plan is limited to max 15 questions per custom test. Upgrade for up to 180 questions.',
      });
    }

    const baseMatch = { exam };
    if (['easy', 'medium', 'hard'].includes(difficulty)) {
      baseMatch.difficulty = difficulty;
    }
    if (isPremium && pyqOnly) {
      baseMatch.isPYQ = true;
      if (year && String(year).trim()) {
        baseMatch.source = { $regex: String(year).trim(), $options: 'i' };
      }
    }

    let sampledQuestions = [];

    if (mode === 'full_mock') {
      const presetTargets =
        exam === 'NEET'
          ? [
              { subject: 'Physics', count: 45 },
              { subject: 'Chemistry', count: 45 },
              { subject: 'Biology', count: 90 },
            ]
          : exam === 'JEE_ADVANCED'
            ? [
                { subject: 'Physics', count: 18 },
                { subject: 'Chemistry', count: 18 },
                { subject: 'Mathematics', count: 18 },
              ]
            : [
                { subject: 'Physics', count: 25 },
                { subject: 'Chemistry', count: 25 },
                { subject: 'Mathematics', count: 25 },
              ];

      for (const bucket of presetTargets) {
        const docs = await Question.aggregate([
          { $match: { ...baseMatch, subject: bucket.subject } },
          { $sample: { size: bucket.count } },
        ]);
        sampledQuestions.push(...docs);
      }

      if (sampledQuestions.length === 0) {
        sampledQuestions = await Question.aggregate([
          { $match: baseMatch },
          { $sample: { size: requestedCount } },
        ]);
      }
    } else {
      const subjectArr = Array.isArray(subjects) ? subjects.filter(Boolean) : [];
      const chapterArr = Array.isArray(chapters) ? chapters.filter(Boolean) : [];

      if (mode === 'chapter') {
        if (subjectArr.length > 0) baseMatch.subject = subjectArr[0];
        if (chapterArr.length > 0) baseMatch.chapter = chapterArr[0];
      } else {
        if (subjectArr.length > 0) baseMatch.subject = { $in: subjectArr };
        if (chapterArr.length > 0) baseMatch.chapter = { $in: chapterArr };
      }

      sampledQuestions = await Question.aggregate([
        { $match: baseMatch },
        { $sample: { size: requestedCount } },
      ]);
    }

    if (sampledQuestions.length === 0) {
      return res.status(404).json({
        message: 'No questions found in Question Bank matching these filters. Try broadening your selection.',
      });
    }

    const totalMarks = sampledQuestions.reduce((sum, q) => sum + (q.marks ?? 4), 0);
    const defaultDuration =
      mode === 'full_mock'
        ? 180
        : Math.max(10, Math.round(sampledQuestions.length * (exam === 'NEET' ? 1 : 2.4)));
    const resolvedDuration =
      isPremium && timerEnabled === false
        ? 360
        : Math.max(5, Math.min(360, Number(durationMinutes) || defaultDuration));

    const testType =
      mode === 'full_mock' ? 'FULL_MOCK' : mode === 'part' ? 'PART_TEST' : 'CHAPTER_TEST';

    const titlePrefix =
      mode === 'full_mock'
        ? 'Custom Full Mock'
        : mode === 'part'
          ? 'Custom Part Practice'
          : chapters[0]
            ? `Practice: ${chapters[0]}`
            : 'Custom Chapter Practice';

    const createdTest = await Test.create({
      title: `${titlePrefix} (${sampledQuestions.length} Qs)`,
      exam,
      testType,
      durationMinutes: resolvedDuration,
      totalMarks: Math.max(1, totalMarks),
      questions: sampledQuestions.map((q) => q._id),
      status: 'published',
      showResultImmediately: true,
      isCustomPractice: true,
      createdBy: req.user._id,
    });

    const attempt = await TestAttempt.create({
      testId: createdTest._id,
      studentId: req.user._id,
      status: 'in_progress',
      attemptNumber: 1,
      isOfficialAttempt: false,
      answers: sampledQuestions.map((q) => ({
        questionId: q._id,
        response: null,
        status: 'not_visited',
        timeSpentSeconds: 0,
      })),
      startedAt: new Date(),
    });

    return res.status(201).json({
      testId: createdTest._id,
      startData: {
        attempt: {
          _id: attempt._id,
          tabSwitchCount: 0,
          tabSwitchWarnings: 0,
          answers: attempt.answers,
        },
        remainingSeconds: resolvedDuration * 60,
        test: {
          _id: createdTest._id,
          title: createdTest.title,
          exam: createdTest.exam,
          durationMinutes: createdTest.durationMinutes,
          totalMarks: createdTest.totalMarks,
          questions: sampledQuestions.map(sanitizeQuestionForExam),
        },
      },
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to generate custom practice test', error: err.message });
  }
});

module.exports = router;
