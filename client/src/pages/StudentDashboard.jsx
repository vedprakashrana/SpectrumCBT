import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Play,
  TrendingUp,
  Clock,
  Award,
  Target,
  CheckCircle2,
  ClipboardList,
  HelpCircle,
  BarChart2,
  ArrowRight,
  Crown,
  Lock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import DashboardLayout from '../components/DashboardLayout';
import { STUDENT_NAV_ITEMS } from '../constants/studentNav';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { getExamBadgeClass, getExamLabel } from '../utils/examBadge';

function matchesExamGroup(exam, group) {
  if (group === 'ALL') return true;
  if (group === 'NEET') return exam === 'NEET';
  return exam === 'JEE_MAIN' || exam === 'JEE_ADVANCED';
}

function CustomScoreTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const pt = payload[0].payload;
  return (
    <div className="max-w-xs rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg">
      <p className="font-bold text-slate-900">{pt.fullTitle}</p>
      <p className="mt-0.5 text-[11px] text-slate-500">{pt.dateLabel}</p>
      <div className="mt-2 flex items-center gap-3">
        <span className="font-semibold text-blue-700">
          Score: {pt.score}
          {pt.maxMarks ? ` / ${pt.maxMarks}` : ''}
        </span>
        <span className="font-semibold text-cyan-700">Accuracy: {pt.accuracy}%</span>
      </div>
    </div>
  );
}

export default function StudentDashboard() {
  const { user } = useAuth();
  const defaultGroup = user?.targetExam === 'NEET' ? 'NEET' : 'JEE';
  const [examFocus, setExamFocus] = useState(defaultGroup);
  const [tests, setTests] = useState([]);
  const [recentAttempts, setRecentAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest('/student/tests')
      .then((data) => {
        if (!active) return;
        setTests(data.tests || []);
        setRecentAttempts(data.recentAttempts || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load dashboard data');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const testsAttempted = recentAttempts.length;
  const avgScore =
    testsAttempted > 0
      ? Math.round(recentAttempts.reduce((sum, a) => sum + (a.score || 0), 0) / testsAttempted)
      : 0;

  const bestAttempt = useMemo(() => {
    if (testsAttempted === 0) return null;
    return recentAttempts.reduce((best, cur) =>
      (cur.score || 0) > (best.score || 0) ? cur : best
    );
  }, [recentAttempts, testsAttempted]);

  const bestScore = bestAttempt ? bestAttempt.score || 0 : 0;
  const bestMaxMarks = bestAttempt?.testId?.totalMarks || null;

  const avgAccuracy =
    testsAttempted > 0
      ? Math.round(recentAttempts.reduce((sum, a) => sum + (a.accuracy || 0), 0) / testsAttempted)
      : 0;

  const latestAttempt = recentAttempts[0] || null;
  const previousAttempt = recentAttempts[1] || null;
  const scoreDelta =
    latestAttempt && previousAttempt
      ? (latestAttempt.score || 0) - (previousAttempt.score || 0)
      : null;

  const chartData = useMemo(() => {
    return [...recentAttempts]
      .slice(0, 10)
      .reverse()
      .map((a, idx) => {
        const dt = a.submittedAt || a.createdAt;
        const dateLabel = dt
          ? new Date(dt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
          : `Test ${idx + 1}`;
        return {
          shortLabel: `T${idx + 1}`,
          fullTitle: a.testId?.title || `Test ${idx + 1}`,
          dateLabel,
          score: a.score ?? 0,
          maxMarks: a.testId?.totalMarks || null,
          accuracy: a.accuracy ?? 0,
        };
      });
  }, [recentAttempts]);

  const prioritizedTests = useMemo(() => {
    const unattempted = tests.filter((t) => !t.latestAttempt);
    const pool = unattempted.length > 0 ? unattempted : tests;
    if (examFocus === 'ALL') return pool;

    const matching = pool.filter((t) => matchesExamGroup(t.exam, examFocus));
    const others = pool.filter((t) => !matchesExamGroup(t.exam, examFocus));
    return [...matching, ...others];
  }, [tests, examFocus]);

  const isStudent = user?.role === 'student';
  const hasCustomPractice = Boolean(
    user?.hasCustomPractice ?? user?.capabilities?.customPractice
  );
  const isAdminRevoked = user?.adminGrantStatus === 'revoked';
  const practicePricing = user?.practicePricing || {};
  const practicePrice = practicePricing.priceInr || user?.practicePriceInr || 99;
  const compareAtPrice =
    practicePricing.compareAtPriceInr > practicePrice
      ? practicePricing.compareAtPriceInr
      : null;
  const offerLabel = practicePricing.offerActive ? practicePricing.offerLabel : '';

  const liveCount = tests.filter(
    (t) => !t.isUpcoming && t.latestAttempt?.status !== 'submitted'
  ).length;

  return (
    <DashboardLayout
      title={`Welcome, ${user?.name || 'Student'}`}
      subtitle="Spectrum Career Institute, Giridih — Official Test Series Portal"
      navItems={STUDENT_NAV_ITEMS}
    >
      {error && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Hero Banner with Target Exam Switcher */}
      <div className="mb-5 flex flex-col gap-4 rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-cyan-950 p-4 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-cyan-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-200 ring-1 ring-inset ring-cyan-400/30">
              Target: {user?.targetExam === 'NEET' ? 'NEET (UG)' : 'JEE Main & Adv'}
            </span>
            <div className="inline-flex rounded-lg bg-white/10 p-0.5 text-[11px] font-semibold">
              {[
                { id: 'JEE', label: 'JEE' },
                { id: 'NEET', label: 'NEET' },
                { id: 'ALL', label: 'All' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setExamFocus(opt.id)}
                  className={`rounded-md px-2.5 py-0.5 transition ${
                    examFocus === opt.id
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <h2 className="text-base font-bold sm:text-lg">
            Distraction-Free NTA CBT Practice
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasCustomPractice ? (
            <Link
              to="/student/practice"
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300/35 bg-cyan-500/20 px-3.5 py-2 text-xs font-bold text-cyan-100 transition hover:bg-cyan-500/30"
            >
              Open Custom Practice
            </Link>
          ) : isStudent && isAdminRevoked ? (
            <Link
              to="/student/practice"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/30 bg-slate-800/60 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
            >
              <Lock className="h-3.5 w-3.5 text-amber-300" />
              Custom Practice Locked (Admin)
            </Link>
          ) : isStudent ? (
            <Link
              to="/student/practice"
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-400/15 px-3.5 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-400/25"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Unlock ₹{practicePrice}</span>
              {compareAtPrice && (
                <span className="line-through text-amber-200/60 font-medium">
                  ₹{compareAtPrice}
                </span>
              )}
              {offerLabel && (
                <span className="rounded-md bg-emerald-400/25 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                  {offerLabel}
                </span>
              )}
            </Link>
          ) : null}
          {latestAttempt && (
            <Link
              to={`/student/results/${latestAttempt._id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/15"
            >
              <BarChart2 className="h-3.5 w-3.5 text-cyan-300" />
              View Last Analysis
            </Link>
          )}
          <Link
            to="/student/tests"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:from-blue-600 hover:to-cyan-600"
          >
            <ClipboardList className="h-4 w-4" />
            Browse My Test Series
          </Link>
        </div>
      </div>

      {/* 4 Summary KPI Cards (Harmonized Spectrum CBT Palette) */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition hover:border-blue-200 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Tests Attempted
            </span>
            <span className="rounded-lg bg-blue-50 p-1.5 text-blue-600">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? '—' : testsAttempted}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {liveCount > 0 ? `${liveCount} live test(s) open` : 'Submitted exam scripts'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition hover:border-blue-200 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Average Score
            </span>
            <span className="rounded-lg bg-cyan-50 p-1.5 text-cyan-700">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-blue-700">
            {loading ? '—' : avgScore}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {scoreDelta !== null ? (
              <span className={scoreDelta >= 0 ? 'font-semibold text-blue-700' : 'text-slate-600'}>
                {scoreDelta >= 0 ? `+${scoreDelta}` : scoreDelta} vs previous test
              </span>
            ) : testsAttempted > 0 ? (
              `Across ${testsAttempted} test(s)`
            ) : (
              'No attempts yet'
            )}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition hover:border-blue-200 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Best Score
            </span>
            <span className="rounded-lg bg-blue-50 p-1.5 text-blue-700">
              <Award className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? '—' : bestScore}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {bestMaxMarks ? `Out of ${bestMaxMarks} max marks` : 'Highest single-test score'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition hover:border-blue-200 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Overall Accuracy
            </span>
            <span className="rounded-lg bg-cyan-50 p-1.5 text-cyan-700">
              <Target className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? '—' : `${avgAccuracy}%`}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {testsAttempted === 0
              ? 'Complete a test to measure'
              : `Latest test: ${latestAttempt?.accuracy ?? 0}% accuracy`}
          </p>
        </div>
      </div>

      {/* Score Trend + Active/Upcoming Tests */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-blue-600" />
              <h3 className="text-base font-bold text-slate-900">Score Trend</h3>
            </div>
            {chartData.length > 0 && (
              <span className="text-[11px] font-medium text-slate-500">
                Last {chartData.length} submitted test{chartData.length > 1 ? 's' : ''}
              </span>
            )}
          </div>

          {chartData.length === 0 ? (
            <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center">
              <TrendingUp className="mb-2 h-7 w-7 text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">No score history yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Complete your first test to track score and accuracy progression here.
              </p>
            </div>
          ) : chartData.length === 1 ? (
            <div className="flex h-56 flex-col justify-between rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50/70 to-cyan-50/50 p-5">
              <div>
                <span className="inline-flex rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                  First Attempt Recorded • {chartData[0].dateLabel}
                </span>
                <h4 className="mt-2.5 text-base font-bold text-slate-900">
                  {chartData[0].fullTitle}
                </h4>
              </div>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-center gap-6">
                  <div>
                    <p className="text-[11px] font-semibold uppercase text-slate-500">Score</p>
                    <p className="text-2xl font-extrabold text-blue-700">
                      {chartData[0].score}
                      {chartData[0].maxMarks ? (
                        <span className="text-sm font-semibold text-slate-500">
                          {' '}
                          / {chartData[0].maxMarks}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase text-slate-500">Accuracy</p>
                    <p className="text-2xl font-extrabold text-cyan-700">
                      {chartData[0].accuracy}%
                    </p>
                  </div>
                </div>
                {latestAttempt && (
                  <Link
                    to={`/student/results/${latestAttempt._id}`}
                    className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    View Scorecard
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                Complete 1 more test to unlock your multi-test Score Trend chart.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartData}
                  margin={{ top: 10, right: 28, left: 4, bottom: 20 }}
                >
                  <defs>
                    <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0284c7" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#0284c7" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    interval={0}
                    padding={{ left: 14, right: 24 }}
                    tickMargin={8}
                    label={{
                      value: 'Test Attempt (hover for title & date)',
                      position: 'insideBottom',
                      offset: -12,
                      fontSize: 11,
                      fill: '#64748b',
                    }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#475569' }}
                    width={42}
                    label={{
                      value: 'Score',
                      angle: -90,
                      position: 'insideLeft',
                      fontSize: 11,
                      fill: '#64748b',
                    }}
                  />
                  <Tooltip content={<CustomScoreTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#0284c7"
                    strokeWidth={2.5}
                    fill="url(#scoreGrad)"
                    dot={{ r: 3.5, fill: '#0284c7', strokeWidth: 2, stroke: '#ffffff' }}
                    activeDot={{ r: 5 }}
                    name="Score"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Active & Upcoming Tests Panel */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
          <div className="mb-3.5 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">Active &amp; Upcoming Tests</h3>
              <p className="text-[11px] text-slate-500">
                {examFocus === 'ALL'
                  ? 'Showing all exams'
                  : `Prioritizing ${examFocus} tests`}
              </p>
            </div>
            <Link
              to="/student/tests"
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              View all
            </Link>
          </div>

          {latestAttempt && (
            <Link
              to={`/student/results/${latestAttempt._id}`}
              className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/70 px-3 py-2 text-xs font-semibold text-blue-800 transition hover:bg-blue-100/70"
            >
              <span className="truncate">
                Last Analysis: {latestAttempt.testId?.title || 'Recent Test'} (
                {latestAttempt.score}
                {latestAttempt.testId?.totalMarks ? `/${latestAttempt.testId.totalMarks}` : ''})
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </Link>
          )}

          {loading ? (
            <p className="py-4 text-sm text-slate-500">Loading tests...</p>
          ) : prioritizedTests.length === 0 ? (
            <p className="py-4 text-sm text-slate-500">
              No tests are live right now. Spectrum Career Institute, Giridih will publish upcoming tests soon.
            </p>
          ) : (
            <div className="space-y-2.5">
              {prioritizedTests.slice(0, 4).map((t) => {
                const isSubmitted = t.latestAttempt?.status === 'submitted';
                return (
                  <div
                    key={t._id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 transition hover:border-blue-200"
                  >
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${getExamBadgeClass(
                          t.exam
                        )}`}
                      >
                        {getExamLabel(t.exam)}
                      </span>
                      {t.isUpcoming ? (
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                          Starts{' '}
                          {new Date(t.startTime).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </span>
                      ) : isSubmitted ? (
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          Unlocked • Attempted
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-600">
                          <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                          LIVE
                        </span>
                      )}
                    </div>

                    <p
                      title={t.title}
                      className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900"
                    >
                      {t.title}
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[11px] font-medium text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <HelpCircle className="h-3 w-3 text-blue-600" />
                        {t.questionCount} Qs
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-cyan-600" />
                        {t.durationMinutes} mins
                      </span>
                    </div>

                    <div className="mt-2.5">
                      {t.isUpcoming ? (
                        <span className="text-[11px] font-semibold text-amber-700">
                          Opens{' '}
                          {new Date(t.startTime).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}{' '}
                          at{' '}
                          {new Date(t.startTime).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      ) : isSubmitted ? (
                        <div className="flex flex-wrap items-center gap-3">
                          <Link
                            to={`/student/results/${t.latestAttempt._id}`}
                            className="text-xs font-semibold text-emerald-700 hover:underline"
                          >
                            View Result ({t.latestAttempt.score}/{t.totalMarks})
                          </Link>
                          {t.canReattempt && (
                            <Link
                              to={`/exam/${t._id}/instructions`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                            >
                              <Play className="h-3.5 w-3.5" />
                              Reattempt
                            </Link>
                          )}
                        </div>
                      ) : (
                        <Link
                          to={`/exam/${t._id}/instructions`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Start Test
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
