const express = require('express');
const Test = require('../models/Test');
const TestSeries = require('../models/TestSeries');
const Enrollment = require('../models/Enrollment');
const PaymentOrder = require('../models/PaymentOrder');
const TestAttempt = require('../models/TestAttempt');
const { protect, authorizeRoles } = require('../middleware/auth');
const { classifyTestStatus } = require('../utils/testStatus');
const { syncDefaultTestSeries } = require('../utils/testSeriesSync');
const {
  resolveUserEntitlements,
  canAccessPaidTestSeries,
} = require('../utils/entitlements');

const router = express.Router();

router.use(protect, authorizeRoles('student', 'admin'));

const REATTEMPT_COOLDOWN_MS = 5 * 60 * 60 * 1000; // 5 hours

function getReattemptState(attemptsForTest, nowMs = Date.now()) {
  if (!Array.isArray(attemptsForTest) || attemptsForTest.length === 0) {
    return {
      latest: null,
      attemptCount: 0,
      canReattempt: true,
      nextReattemptAt: null,
      inProgressLocked: false,
    };
  }
  const latest = attemptsForTest[0];
  if (latest.status === 'in_progress') {
    return {
      latest,
      attemptCount: attemptsForTest.length,
      canReattempt: false,
      nextReattemptAt: null,
      inProgressLocked: true,
    };
  }
  const submittedTime = new Date(latest.submittedAt || latest.updatedAt || latest.createdAt).getTime();
  const nextReattemptMs = submittedTime + REATTEMPT_COOLDOWN_MS;
  const canReattempt = nowMs >= nextReattemptMs;
  return {
    latest,
    attemptCount: attemptsForTest.length,
    canReattempt,
    nextReattemptAt: canReattempt ? null : new Date(nextReattemptMs).toISOString(),
    inProgressLocked: false,
  };
}

function computeRemainingSeconds(test, attempt) {
  const durationSec = (test.durationMinutes || 60) * 60;
  const elapsedSec = Math.floor((Date.now() - new Date(attempt.startedAt).getTime()) / 1000);
  return Math.max(durationSec - elapsedSec, 0);
}

function sanitizeQuestionForExam(q) {
  return {
    _id: q._id,
    exam: q.exam,
    subject: q.subject,
    chapter: q.chapter,
    conceptTag: q.conceptTag,
    difficulty: q.difficulty,
    questionType: q.questionType,
    questionText: q.questionText,
    questionTextHi: q.questionTextHi,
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

function isAttempted(response) {
  if (response === null || response === undefined) return false;
  if (Array.isArray(response)) return response.length > 0;
  return String(response).trim() !== '';
}

function evaluateResponse(question, response) {
  if (!isAttempted(response)) {
    return { attempted: false, isCorrect: false, isPartial: false, delta: 0, negativeLost: 0 };
  }

  const marks = question.marks ?? 4;
  const neg = Math.abs(question.negativeMarks ?? 1);
  const rawType = String(question.questionType || question.type || '').trim().toLowerCase();
  const isMultiCorrect = ['multicorrect', 'multi_correct', 'multi-correct', 'mcq_multi', 'msq'].includes(rawType);
  let isCorrect = false;

  if (rawType === 'mcq_single' || rawType === 'mcq') {
    isCorrect =
      String(response).trim().toUpperCase() ===
      String(question.correctAnswer).trim().toUpperCase();
  } else if (isMultiCorrect) {
    const normalizeLetters = (val) => [
      ...new Set(
        (Array.isArray(val) ? val : String(val ?? '').split(','))
          .map((s) => String(s).trim().toUpperCase())
          .filter(Boolean)
      ),
    ].sort();

    const expected = normalizeLetters(question.correctAnswer);
    const actual = normalizeLetters(response);

    if (actual.length === 0) {
      return { attempted: false, isCorrect: false, isPartial: false, delta: 0, negativeLost: 0 };
    }

    const hasWrongSelection = actual.some((val) => !expected.includes(val));
    if (hasWrongSelection) {
      return { attempted: true, isCorrect: false, isPartial: false, delta: -neg, negativeLost: neg };
    }

    if (actual.length === expected.length && expected.every((val, idx) => val === actual[idx])) {
      return { attempted: true, isCorrect: true, isPartial: false, delta: marks, negativeLost: 0 };
    }

    // JEE Advanced partial marking (defaults to enabled for MultiCorrect unless explicitly false)
    if (question.partialMarking !== false) {
      let partialMarks = -neg;
      if (expected.length >= 4 && actual.length === 3) {
        partialMarks = 3;
      } else if (expected.length >= 3 && actual.length === 2) {
        partialMarks = 2;
      } else if (expected.length >= 2 && actual.length === 1) {
        partialMarks = 1;
      }
      const isPartial = partialMarks > 0;
      return {
        attempted: true,
        isCorrect: false,
        isPartial,
        delta: partialMarks,
        negativeLost: partialMarks < 0 ? Math.abs(partialMarks) : 0,
      };
    }

    return { attempted: true, isCorrect: false, isPartial: false, delta: -neg, negativeLost: neg };
  } else if (rawType === 'numerical') {
    const actualNum = Number(response);
    const expectedNum = Number(question.correctAnswer);
    isCorrect =
      Number.isFinite(actualNum) &&
      Number.isFinite(expectedNum) &&
      Math.abs(actualNum - expectedNum) <= 0.01;
  }

  if (isCorrect) {
    return { attempted: true, isCorrect: true, isPartial: false, delta: marks, negativeLost: 0 };
  }
  return { attempted: true, isCorrect: false, isPartial: false, delta: -neg, negativeLost: neg };
}

async function finalizeAttemptSubmission(attempt, test, incomingAnswers = null, meta = {}) {
  if (attempt.status === 'submitted') return attempt;

  if (Array.isArray(incomingAnswers)) {
    const incomingMap = new Map(
      incomingAnswers.map((a) => [String(a.questionId), a])
    );
    attempt.answers = attempt.answers.map((existing) => {
      const inc = incomingMap.get(String(existing.questionId));
      if (!inc) return existing;
      return {
        questionId: existing.questionId,
        response: inc.response !== undefined ? inc.response : existing.response,
        status: inc.status || existing.status,
        timeSpentSeconds:
          Number.isFinite(Number(inc.timeSpentSeconds))
            ? Number(inc.timeSpentSeconds)
            : existing.timeSpentSeconds,
      };
    });
  }

  const answerMap = new Map(
    attempt.answers.map((a) => [String(a.questionId), a])
  );

  let totalScore = 0;
  let attemptedCount = 0;
  let correctCount = 0;
  const subjectBreakdown = {};

  for (const q of test.questions || []) {
    const ans = answerMap.get(String(q._id));
    const evaluation = evaluateResponse(q, ans?.response);

    totalScore += evaluation.delta;
    if (evaluation.attempted) attemptedCount += 1;
    if (evaluation.isCorrect) correctCount += 1;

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
    subjectBreakdown[subj].score += evaluation.delta;
    if (evaluation.attempted) {
      subjectBreakdown[subj].attempted += 1;
      if (evaluation.isCorrect) subjectBreakdown[subj].correct += 1;
      else if (!evaluation.isPartial) subjectBreakdown[subj].incorrect += 1;
    }
  }

  const accuracy =
    attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0;

  const resolvedAutoSubmitted = Boolean(meta.autoSubmitted);
  const resolvedReason = ['MANUAL', 'TIME_UP', 'TAB_SWITCH_VIOLATION'].includes(meta.reason)
    ? meta.reason
    : resolvedAutoSubmitted
      ? 'TIME_UP'
      : 'MANUAL';
  const finalTabCount = Math.max(
    Number(meta.tabSwitchCount) || 0,
    attempt.tabSwitchWarnings || 0,
    attempt.tabSwitchCount || 0
  );

  attempt.score = totalScore;
  attempt.accuracy = accuracy;
  attempt.subjectBreakdown = subjectBreakdown;
  attempt.autoSubmitted = resolvedAutoSubmitted;
  attempt.submissionReason = resolvedReason;
  attempt.tabSwitchCount = finalTabCount;
  attempt.tabSwitchWarnings = finalTabCount;
  attempt.status = 'submitted';
  attempt.submittedAt = new Date();
  await attempt.save();
  return attempt;
}

/**
 * GET /api/student/tests
 * Returns all Admin-published tests (including upcoming scheduled tests) with attempt status.
 * Auto-submits any expired in_progress attempts.
 */
function enrichTestsForStudent(tests, attempts, now) {
  const attemptsByTest = new Map();
  for (const att of attempts) {
    const tid = String(att.testId?._id || att.testId);
    if (!attemptsByTest.has(tid)) attemptsByTest.set(tid, []);
    attemptsByTest.get(tid).push(att);
  }

  return tests.map((t) => {
    const testAttempts = attemptsByTest.get(String(t._id)) || [];
    const { latest, attemptCount, canReattempt, nextReattemptAt } = getReattemptState(
      testAttempts,
      now.getTime()
    );
    const lifecycleStatus = classifyTestStatus(t, now);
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
      startTime: t.startTime || null,
      endTime: t.endTime || null,
      isUpcoming: lifecycleStatus === 'upcoming',
      lifecycleStatus,
      attemptCount,
      canReattempt,
      nextReattemptAt,
      latestAttempt: latest
        ? {
            _id: latest._id,
            status: latest.status,
            score: latest.score,
            accuracy: latest.accuracy,
            attemptNumber: latest.attemptNumber || 1,
            isOfficialAttempt: latest.isOfficialAttempt !== false,
            startedAt: latest.startedAt,
            submittedAt: latest.submittedAt,
          }
        : null,
    };
  });
}

router.get('/tests', async (req, res) => {
  try {
    const now = new Date();
    const tests = await Test.find({
      status: 'published',
      isCustomPractice: { $ne: true },
      $or: [{ endTime: { $exists: false } }, { endTime: null }, { endTime: { $gte: now } }],
    }).sort({ createdAt: -1 });

    const attempts = await TestAttempt.find({ studentId: req.user._id })
      .sort({ createdAt: -1 })
      .populate('testId', 'title exam totalMarks durationMinutes');

    // Auto-submit any in_progress attempt whose duration has expired
    for (const att of attempts) {
      if (att.status === 'in_progress' && att.testId) {
        if (computeRemainingSeconds(att.testId, att) <= 0) {
          const fullTest = await Test.findById(att.testId._id).populate('questions');
          if (fullTest) {
            await finalizeAttemptSubmission(att, fullTest);
          }
        }
      }
    }

    const enrichedTests = enrichTestsForStudent(tests, attempts, now);
    const submittedAttempts = attempts.filter((a) => a.status === 'submitted');

    return res.json({
      tests: enrichedTests,
      recentAttempts: submittedAttempts,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load student tests', error: err.message });
  }
});

/**
 * GET /api/student/test-series
 * Returns published TestSeries playlists with ordered, enriched tests.
 */
router.get('/test-series', async (req, res) => {
  try {
    await syncDefaultTestSeries({ onlyIfEmpty: true });

    const now = new Date();
    const [seriesList, tests, attempts, enrollments, paymentOrders, entitlements] = await Promise.all([
      TestSeries.find({ isPublished: true }).sort({ createdAt: 1 }),
      Test.find({
        status: 'published',
        isCustomPractice: { $ne: true },
        $or: [{ endTime: { $exists: false } }, { endTime: null }, { endTime: { $gte: now } }],
      }),
      TestAttempt.find({ studentId: req.user._id })
        .sort({ createdAt: -1 })
        .populate('testId', 'title exam totalMarks durationMinutes'),
      Enrollment.find({ userId: req.user._id }).select('seriesId'),
      PaymentOrder.find({ userId: req.user._id }).sort({ createdAt: -1 }),
      resolveUserEntitlements(req.user),
    ]);

    const enrolledSeriesIds = new Set(enrollments.map((e) => String(e.seriesId)));
    const latestOrderBySeries = new Map();
    for (const po of paymentOrders) {
      const sid = String(po.seriesId);
      if (!latestOrderBySeries.has(sid)) {
        latestOrderBySeries.set(sid, {
          _id: po._id,
          status: po.status,
          method: po.method,
          utrOrTxnId: po.utrOrTxnId,
          rejectionReason: po.rejectionReason || '',
          createdAt: po.createdAt,
        });
      }
    }

    for (const att of attempts) {
      if (att.status === 'in_progress' && att.testId) {
        if (computeRemainingSeconds(att.testId, att) <= 0) {
          const fullTest = await Test.findById(att.testId._id).populate('questions');
          if (fullTest) {
            await finalizeAttemptSubmission(att, fullTest);
          }
        }
      }
    }

    const enrichedTests = enrichTestsForStudent(tests, attempts, now);
    const testMap = new Map(enrichedTests.map((t) => [String(t._id), t]));

    const series = seriesList.map((s) => {
      const orderedTests = (s.testIds || [])
        .map((id) => testMap.get(String(id)))
        .filter(Boolean);

      const isEnrolled =
        req.user.role === 'admin' ||
        enrolledSeriesIds.has(String(s._id)) ||
        (s.enrolledUsers || []).some((u) => String(u) === String(req.user._id)) ||
        (s.accessType === 'PAID' && canAccessPaidTestSeries(entitlements, s._id));

      const latestPaymentOrder = latestOrderBySeries.get(String(s._id)) || null;
      const isAwaitingManualVerification =
        !isEnrolled &&
        latestPaymentOrder?.method === 'UPI_MANUAL' &&
        latestPaymentOrder?.status === 'PENDING';
      const checkoutState = isEnrolled
        ? 'enrolled'
        : isAwaitingManualVerification
          ? 'awaiting_verification'
          : latestPaymentOrder?.status === 'FAILED'
            ? 'failed'
            : latestPaymentOrder?.status === 'CANCELLED'
              ? 'cancelled'
              : 'none';

      return {
        _id: s._id,
        title: s.title,
        exam: s.exam,
        seriesType: s.seriesType,
        description: s.description || '',
        isPublished: s.isPublished,
        accessType: s.accessType || 'FREE',
        price: Number(s.price || 0),
        originalPrice: Number(s.originalPrice || 0),
        thumbnailUrl: s.thumbnailUrl || '',
        isEnrolled,
        hasPendingPayment: isAwaitingManualVerification,
        checkoutState,
        latestPaymentOrder,
        tests: orderedTests,
      };
    });

    return res.json({ series });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load test series', error: err.message });
  }
});

/**
 * POST /api/student/test-series/:seriesId/enroll
 * One-click free enrollment for FREE series (paid series require admin unlock/payment).
 */
router.post('/test-series/:seriesId/enroll', async (req, res) => {
  try {
    const series = await TestSeries.findOne({ _id: req.params.seriesId, isPublished: true });
    if (!series) {
      return res.status(404).json({ message: 'Test series not found' });
    }

    const alreadyEnrolled =
      (series.enrolledUsers || []).some((u) => String(u) === String(req.user._id)) ||
      Boolean(await Enrollment.exists({ userId: req.user._id, seriesId: series._id }));

    if (alreadyEnrolled) {
      return res.json({ enrolled: true, seriesId: series._id });
    }

    if (series.accessType === 'PAID' && req.user.role !== 'admin') {
      return res.status(402).json({
        message:
          'This is a paid Test Series. Please complete payment or contact Spectrum Career Institute, Giridih to unlock access.',
        requiresPayment: true,
        price: series.price || 0,
      });
    }

    await Enrollment.findOneAndUpdate(
      { userId: req.user._id, seriesId: series._id },
      {
        $setOnInsert: {
          userId: req.user._id,
          seriesId: series._id,
          paymentStatus: series.accessType === 'PAID' ? 'ADMIN_GRANTED' : 'FREE',
          enrolledAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );

    await TestSeries.updateOne(
      { _id: series._id },
      { $addToSet: { enrolledUsers: req.user._id } }
    );

    return res.status(201).json({ enrolled: true, seriesId: series._id });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to enroll in test series', error: err.message });
  }
});

/**
 * GET /api/student/results
 * Returns history of all submitted tests for the authenticated student.
 */
router.get('/results', async (req, res) => {
  try {
    const results = await TestAttempt.find({
      studentId: req.user._id,
      status: 'submitted',
    })
      .sort({ submittedAt: -1, createdAt: -1 })
      .populate('testId', 'title exam testType totalMarks durationMinutes');

    return res.json({ results });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load results history', error: err.message });
  }
});

/**
 * GET /api/student/tests/:testId/instructions
 * Returns test metadata, marking scheme, and subject breakdown without creating a TestAttempt.
 */
router.get('/tests/:testId/instructions', async (req, res) => {
  try {
    const now = new Date();
    const test = await Test.findOne({
      _id: req.params.testId,
      status: 'published',
    }).populate('questions', 'subject questionType marks negativeMarks questionTextHi');

    if (!test) {
      return res.status(404).json({ message: 'Published test not found' });
    }

    if (
      test.isCustomPractice &&
      String(test.createdBy) !== String(req.user._id) &&
      req.user.role !== 'admin'
    ) {
      return res.status(403).json({ message: 'You do not have access to this custom practice test' });
    }

    const existingAttempts = await TestAttempt.find({
      testId: test._id,
      studentId: req.user._id,
    })
      .sort({ createdAt: -1 })
      .select('_id status score accuracy submittedAt updatedAt createdAt attemptNumber');

    const { latest, attemptCount, canReattempt, nextReattemptAt, inProgressLocked } =
      getReattemptState(existingAttempts, now.getTime());

    const lifecycleStatus = classifyTestStatus(test, now);

    const markingMap = new Map();
    const subjectMap = new Map();
    let hasHindi = false;

    for (const q of test.questions || []) {
      if (q.questionTextHi && String(q.questionTextHi).trim()) {
        hasHindi = true;
      }
      const qType = q.questionType || 'MCQ_SINGLE';
      const marks = q.marks ?? 4;
      const neg = q.negativeMarks ?? 1;
      const markKey = `${qType}:${marks}:${neg}`;
      if (!markingMap.has(markKey)) {
        markingMap.set(markKey, {
          questionType: qType,
          count: 0,
          marks,
          negativeMarks: neg,
        });
      }
      markingMap.get(markKey).count += 1;

      const subj = q.subject || 'General';
      subjectMap.set(subj, (subjectMap.get(subj) || 0) + 1);
    }

    return res.json({
      test: {
        _id: test._id,
        title: test.title,
        exam: test.exam,
        testType: test.testType,
        year: test.year || null,
        shift: test.shift || '',
        durationMinutes: test.durationMinutes,
        totalMarks: test.totalMarks,
        questionCount: Array.isArray(test.questions) ? test.questions.length : 0,
        startTime: test.startTime || null,
        endTime: test.endTime || null,
        lifecycleStatus,
        hasHindi,
        markingSummary: Array.from(markingMap.values()),
        subjectSummary: Array.from(subjectMap.entries()).map(([subject, count]) => ({
          subject,
          count,
        })),
      },
      alreadyAttempted: attemptCount > 0 && !canReattempt,
      canReattempt,
      nextReattemptAt,
      inProgressLocked,
      nextAttemptNumber: attemptCount + 1,
      existingAttempt: latest || null,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load test instructions', error: err.message });
  }
});

/**
 * POST /api/student/tests/:testId/start
 */
router.post('/tests/:testId/start', async (req, res) => {
  try {
    const now = new Date();
    const test = await Test.findOne({
      _id: req.params.testId,
      status: 'published',
    }).populate('questions');

    if (!test) {
      return res.status(404).json({ message: 'Published test not found' });
    }

    if (
      test.isCustomPractice &&
      String(test.createdBy) !== String(req.user._id) &&
      req.user.role !== 'admin'
    ) {
      return res.status(403).json({ message: 'You do not have access to this custom practice test' });
    }

    if (test.startTime && new Date(test.startTime) > now) {
      return res.status(403).json({ message: 'This test has not started yet' });
    }
    if (test.endTime && new Date(test.endTime) < now) {
      return res.status(403).json({ message: 'This test window has ended' });
    }

    // Protect paid series tests: block Start Test unless student is enrolled (or admin)
    if (req.user.role !== 'admin') {
      const containingSeries = await TestSeries.find({
        testIds: test._id,
        isPublished: true,
      });
      const paidSeries = containingSeries.filter((s) => s.accessType === 'PAID');
      if (paidSeries.length > 0 && !containingSeries.some((s) => s.accessType !== 'PAID')) {
        const [hasEnrollmentDoc, entitlements] = await Promise.all([
          Enrollment.exists({
            userId: req.user._id,
            seriesId: { $in: paidSeries.map((s) => s._id) },
          }),
          resolveUserEntitlements(req.user),
        ]);
        const inEnrolledArray = paidSeries.some((s) =>
          (s.enrolledUsers || []).some((u) => String(u) === String(req.user._id))
        );
        const hasGrantedSeriesAccess = paidSeries.some((s) =>
          canAccessPaidTestSeries(entitlements, s._id)
        );
        if (!hasEnrollmentDoc && !inEnrolledArray && !hasGrantedSeriesAccess) {
          return res.status(403).json({
            message:
              'This test belongs to a Paid Test Series. Please enroll or contact Spectrum Career Institute, Giridih to unlock access.',
            requiresEnrollment: true,
          });
        }
      }
    }

    const previousAttempts = await TestAttempt.find({
      testId: test._id,
      studentId: req.user._id,
    }).sort({ createdAt: -1 });

    const { attemptCount, canReattempt, nextReattemptAt, inProgressLocked } = getReattemptState(
      previousAttempts,
      now.getTime()
    );

    if (inProgressLocked) {
      return res.status(403).json({
        message: 'You have an active or abandoned attempt. Resuming mid-test is not allowed.',
      });
    }

    if (attemptCount > 0 && !canReattempt) {
      return res.status(403).json({
        nextReattemptAt,
        message: 'Reattempt is locked for 5 hours after your previous submission.',
      });
    }

    const attemptNumber = attemptCount + 1;
    const isOfficialAttempt = attemptNumber === 1;

    const attempt = await TestAttempt.create({
      testId: test._id,
      studentId: req.user._id,
      status: 'in_progress',
      attemptNumber,
      isOfficialAttempt,
      answers: test.questions.map((q) => ({
        questionId: q._id,
        response: null,
        status: 'not_visited',
        timeSpentSeconds: 0,
      })),
      startedAt: new Date(),
    });

    const remainingSeconds = computeRemainingSeconds(test, attempt);

    return res.json({
      attempt,
      test: {
        _id: test._id,
        title: test.title,
        exam: test.exam,
        testType: test.testType,
        durationMinutes: test.durationMinutes,
        totalMarks: test.totalMarks,
        showResultImmediately: test.showResultImmediately,
        questions: test.questions.map(sanitizeQuestionForExam),
      },
      remainingSeconds,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to start test', error: err.message });
  }
});

/**
 * PUT /api/student/attempts/:attemptId/answer
 */
router.put('/attempts/:attemptId/answer', async (req, res) => {
  try {
    const attempt = await TestAttempt.findOne({
      _id: req.params.attemptId,
      studentId: req.user._id,
    }).populate('testId', 'durationMinutes');

    if (!attempt) {
      return res.status(404).json({ message: 'Attempt not found' });
    }
    if (attempt.status !== 'in_progress') {
      return res.status(400).json({ message: 'Attempt is already submitted' });
    }

    const { questionId, response, status, timeSpentSeconds } = req.body;
    const idx = attempt.answers.findIndex(
      (a) => String(a.questionId) === String(questionId)
    );

    if (idx >= 0) {
      if (response !== undefined) attempt.answers[idx].response = response;
      if (status) attempt.answers[idx].status = status;
      if (Number.isFinite(Number(timeSpentSeconds))) {
        attempt.answers[idx].timeSpentSeconds = Math.max(Number(timeSpentSeconds), 0);
      }
    } else {
      attempt.answers.push({
        questionId,
        response: response ?? null,
        status: status || 'not_visited',
        timeSpentSeconds: Number(timeSpentSeconds) || 0,
      });
    }

    await attempt.save();
    const remainingSeconds = computeRemainingSeconds(attempt.testId, attempt);
    return res.json({ ok: true, remainingSeconds });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to save answer', error: err.message });
  }
});

/**
 * POST /api/student/attempts/:attemptId/warning
 */
router.post('/attempts/:attemptId/warning', async (req, res) => {
  try {
    const attempt = await TestAttempt.findOneAndUpdate(
      { _id: req.params.attemptId, studentId: req.user._id, status: 'in_progress' },
      { $inc: { tabSwitchWarnings: 1, tabSwitchCount: 1 } },
      { new: true }
    );
    if (!attempt) {
      return res.status(404).json({ message: 'Active attempt not found' });
    }
    return res.json({
      tabSwitchWarnings: attempt.tabSwitchWarnings,
      tabSwitchCount: attempt.tabSwitchCount,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to log warning', error: err.message });
  }
});

/**
 * POST /api/student/attempts/:attemptId/submit
 */
router.post('/attempts/:attemptId/submit', async (req, res) => {
  try {
    const attempt = await TestAttempt.findOne({
      _id: req.params.attemptId,
      studentId: req.user._id,
    });

    if (!attempt) {
      return res.status(404).json({ message: 'Attempt not found' });
    }
    if (attempt.status === 'submitted') {
      return res.json({ attempt });
    }

    const test = await Test.findById(attempt.testId).populate('questions');
    if (!test) {
      return res.status(404).json({ message: 'Test not found' });
    }

    await finalizeAttemptSubmission(attempt, test, req.body?.answers, {
      autoSubmitted: Boolean(req.body?.autoSubmitted),
      reason: req.body?.reason,
      tabSwitchCount: req.body?.tabSwitchCount,
    });

    return res.json({ attempt });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to submit test', error: err.message });
  }
});

/**
 * GET /api/student/attempts/:attemptId/result
 */
router.get('/attempts/:attemptId/result', async (req, res) => {
  try {
    const attempt = await TestAttempt.findOne({
      _id: req.params.attemptId,
      studentId: req.user._id,
    });
    if (!attempt) {
      return res.status(404).json({ message: 'Attempt not found' });
    }

    const test = await Test.findById(attempt.testId).populate('questions');
    if (!test) {
      return res.status(404).json({ message: 'Test not found' });
    }

    const answerMap = new Map(
      attempt.answers.map((a) => [String(a.questionId), a])
    );

    let negativeMarksLost = 0;
    const review = test.questions.map((q) => {
      const ans = answerMap.get(String(q._id));
      const evaluation = evaluateResponse(q, ans?.response);
      negativeMarksLost += evaluation.negativeLost;
      return {
        question: q,
        response: ans?.response ?? null,
        status: ans?.status || 'not_visited',
        timeSpentSeconds: ans?.timeSpentSeconds || 0,
        isCorrect: evaluation.isCorrect,
        isPartial: Boolean(evaluation.isPartial),
        attempted: evaluation.attempted,
        marksAwarded: evaluation.delta,
      };
    });

    const leaderboard = await TestAttempt.find({
      testId: test._id,
      status: 'submitted',
      $or: [{ isOfficialAttempt: true }, { isOfficialAttempt: { $exists: false } }],
    })
      .sort({ score: -1, accuracy: -1, submittedAt: 1 })
      .limit(20)
      .populate('studentId', 'name targetExam');

    return res.json({
      attempt,
      test: {
        _id: test._id,
        title: test.title,
        exam: test.exam,
        totalMarks: test.totalMarks,
        durationMinutes: test.durationMinutes,
      },
      negativeMarksLost,
      review,
      leaderboard,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load result', error: err.message });
  }
});

router.evaluateResponse = evaluateResponse;
module.exports = router;
