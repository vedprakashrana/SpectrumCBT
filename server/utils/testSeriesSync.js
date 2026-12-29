const Test = require('../models/Test');
const TestSeries = require('../models/TestSeries');

const EXAM_LABELS = {
  JEE_MAIN: 'JEE Main',
  JEE_ADVANCED: 'JEE Advanced',
  NEET: 'NEET (UG)',
};

function getBucketForTest(test) {
  const exam = test.exam || 'JEE_MAIN';
  const isPyq = test.testType === 'PYQ' || Boolean(test.isPYQ);
  const seriesType = isPyq
    ? 'PYQ'
    : test.testType === 'FULL_MOCK'
      ? 'FULL_LENGTH'
      : 'CUSTOM';

  const examLabel = EXAM_LABELS[exam] || exam;
  let title = `${examLabel} Custom Test Series`;
  let description = `Curated ${examLabel} practice & chapter tests.`;

  if (seriesType === 'FULL_LENGTH') {
    title = `${examLabel} Full Length Test Series`;
    description = `Complete NTA-pattern full syllabus mock tests for ${examLabel}.`;
  } else if (seriesType === 'PYQ') {
    title = `${examLabel} Previous Year Papers (PYQ)`;
    description = `Official ${examLabel} previous year question papers with solutions.`;
  }

  return {
    autoKey: `${exam}:${seriesType}`,
    exam,
    seriesType,
    title,
    description,
  };
}

/**
 * Groups unassigned non-archived tests into default playlists.
 * When `onlyIfEmpty` is true, runs only if no TestSeries documents exist yet.
 */
async function syncDefaultTestSeries({ onlyIfEmpty = true } = {}) {
  const existingCount = await TestSeries.countDocuments();
  if (onlyIfEmpty && existingCount > 0) {
    return { created: 0, assigned: 0 };
  }

  const tests = await Test.find({
    isCustomPractice: { $ne: true },
    status: { $ne: 'archived' },
  })
    .select('_id exam testType isPYQ title createdAt')
    .sort({ createdAt: 1 });

  if (tests.length === 0) {
    return { created: 0, assigned: 0 };
  }

  const allSeries = await TestSeries.find();
  const assignedTestIds = new Set();
  const seriesByAutoKey = new Map();

  for (const s of allSeries) {
    for (const tid of s.testIds || []) {
      assignedTestIds.add(String(tid));
    }
    if (s.autoKey) {
      seriesByAutoKey.set(s.autoKey, s);
    }
  }

  let created = 0;
  let assigned = 0;
  const touchedSeries = new Set();

  for (const t of tests) {
    if (assignedTestIds.has(String(t._id))) continue;

    const bucket = getBucketForTest(t);
    let target = seriesByAutoKey.get(bucket.autoKey);
    if (!target) {
      target = new TestSeries({
        title: bucket.title,
        exam: bucket.exam,
        seriesType: bucket.seriesType,
        description: bucket.description,
        testIds: [],
        isPublished: true,
        isAutoDefault: true,
        autoKey: bucket.autoKey,
      });
      seriesByAutoKey.set(bucket.autoKey, target);
      created += 1;
    }

    target.testIds.push(t._id);
    assignedTestIds.add(String(t._id));
    touchedSeries.add(target);
    assigned += 1;
  }

  for (const s of touchedSeries) {
    await s.save();
  }

  return { created, assigned };
}

module.exports = { syncDefaultTestSeries };
