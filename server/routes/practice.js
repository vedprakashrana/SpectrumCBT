const express = require('express');
const Question = require('../models/Question');
const Test = require('../models/Test');
const TestAttempt = require('../models/TestAttempt');
const TestSeries = require('../models/TestSeries');
const Enrollment = require('../models/Enrollment');
const NoteEnrollment = require('../models/NoteEnrollment');
const PaymentOrder = require('../models/PaymentOrder');
const PracticeBuilderConfig = require('../models/PracticeBuilderConfig');
const PracticeEntitlement = require('../models/PracticeEntitlement');
const { protect, authorizeRoles } = require('../middleware/auth');
const {
  getPracticeConfig: resolvePracticeConfig,
  resolveActivePricing,
  resolveUserEntitlements,
} = require('../utils/entitlements');

const router = express.Router();

function getStartOfDay() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

async function getPracticeConfig() {
  return resolvePracticeConfig();
}

async function isUserPremium(user) {
  const ent = await resolveUserEntitlements(user);
  return Boolean(ent?.capabilities?.customPractice);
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

router.use(protect, authorizeRoles('student', 'admin'));

/**
 * GET /api/practice/meta
 * Returns Premium status, admin-configured price, daily usage, and Question Bank chapters.
 */
router.get('/meta', async (req, res) => {
  try {
    const examFilter = ['JEE_MAIN', 'JEE_ADVANCED', 'NEET'].includes(req.query.exam)
      ? req.query.exam
      : null;

    const todayStart = getStartOfDay();
    const [config, isPremium, usedToday, chapterAgg, recentPracticeTests, latestOrder] =
      await Promise.all([
        getPracticeConfig(),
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
        PaymentOrder.findOne({
          userId: req.user._id,
          purchaseType: 'PRACTICE_BUILDER',
        })
          .sort({ createdAt: -1 })
          .lean(),
      ]);

    const dailyLimit = isPremium ? Number(config.dailyTestLimit || 10) : 0;
    const maxQuestions = 180;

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

    const checkoutState = isPremium
      ? 'unlocked'
      : latestOrder?.status === 'FAILED'
        ? 'failed'
        : latestOrder?.status === 'CANCELLED'
          ? 'cancelled'
          : 'none';

    const activePricing = resolveActivePricing(config);

    return res.json({
      isPremium,
      isEnabled: Boolean(config.isEnabled),
      priceInr: activePricing.priceInr,
      compareAtPriceInr: activePricing.compareAtPriceInr,
      offerLabel: activePricing.offerLabel,
      offerEndsAt: activePricing.offerEndsAt,
      offerActive: activePricing.offerActive,
      dailyLimit,
      usedToday,
      remainingToday: isPremium ? Math.max(0, dailyLimit - usedToday) : 0,
      maxQuestions,
      checkoutState,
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
 * Strictly Premium-only custom practice generator (403 unless active Premium entitlement).
 */
router.post('/generate', async (req, res) => {
  try {
    const config = await getPracticeConfig();
    if (!config.isEnabled && req.user.role !== 'admin') {
      return res.status(503).json({
        message: 'Custom Practice Test Builder is currently disabled by Admin.',
      });
    }

    const isPremium = await isUserPremium(req.user);
    if (!isPremium) {
      return res.status(403).json({
        upgradeRequired: true,
        code: 'PREMIUM_REQUIRED',
        priceInr: Number(config.priceInr || 99),
        message: `Custom Practice Test Builder is strictly Premium-only. Unlock access for ₹${config.priceInr || 99}.`,
      });
    }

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

    const dailyLimit = Number(config.dailyTestLimit || 10);
    const todayStart = getStartOfDay();
    const usedToday = await Test.countDocuments({
      isCustomPractice: true,
      createdBy: req.user._id,
      createdAt: { $gte: todayStart },
    });

    if (usedToday >= dailyLimit) {
      return res.status(403).json({
        code: 'DAILY_LIMIT_REACHED',
        message: `You have reached today's safety cap of ${dailyLimit} custom practice tests.`,
      });
    }

    const requestedCount = Math.max(1, Math.min(180, Number(questionCount) || 15));

    const baseMatch = { exam };
    if (['easy', 'medium', 'hard'].includes(difficulty)) {
      baseMatch.difficulty = difficulty;
    }
    if (pyqOnly) {
      baseMatch.$or = [
        { isPYQ: true },
        { category: 'PYQ' },
        { source: { $regex: 'pyq', $options: 'i' } },
      ];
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
      // Fall back to all difficulties if difficulty filter caused empty match
      if (baseMatch.difficulty) {
        const relaxedMatch = { ...baseMatch };
        delete relaxedMatch.difficulty;
        sampledQuestions = await Question.aggregate([
          { $match: relaxedMatch },
          { $sample: { size: requestedCount } },
        ]);
      }
    }

    if (sampledQuestions.length === 0) {
      const reasonMsg = pyqOnly
        ? 'No PYQ-tagged questions found in these chapters. Uncheck "PYQ Only" to practice all available questions.'
        : 'No questions found in Question Bank matching these filters. Try broadening your selection.';
      return res.status(404).json({
        message: reasonMsg,
      });
    }

    const totalMarks = sampledQuestions.reduce((sum, q) => sum + (q.marks ?? 4), 0);
    const defaultDuration =
      mode === 'full_mock'
        ? 180
        : Math.max(10, Math.round(sampledQuestions.length * (exam === 'NEET' ? 1 : 2.4)));
    const resolvedDuration =
      timerEnabled === false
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

router.getPracticeConfig = getPracticeConfig;
router.isUserPremium = isUserPremium;
module.exports = router;
