import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Play,
  TrendingUp,
  Clock,
  Award,
  Target,
  CheckCircle2,
  ClipboardList,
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
import { getExamLabel } from '../utils/examBadge';

const EXAM_LABELS = {
  JEE_MAIN: 'JEE',
  JEE_ADVANCED: 'JEE',
  NEET: 'NEET',
};

export default function StudentDashboard() {
  const { user } = useAuth();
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
  const bestScore =
    testsAttempted > 0
      ? Math.max(...recentAttempts.map((a) => a.score || 0))
      : 0;
  const avgAccuracy =
    testsAttempted > 0
      ? Math.round(recentAttempts.reduce((sum, a) => sum + (a.accuracy || 0), 0) / testsAttempted)
      : 0;

  const chartData = [...recentAttempts]
    .slice(0, 10)
    .reverse()
    .map((a, idx) => ({
      name: a.testId?.title ? a.testId.title.slice(0, 14) : `Test ${idx + 1}`,
      score: a.score,
      accuracy: a.accuracy,
    }));

  const activeTests = tests.filter((t) => !t.latestAttempt);

  return (
    <DashboardLayout
      title={`Welcome, ${user?.name || 'Student'}`}
      subtitle="Spectrum Career Institute, Giridih — Official Test Series Portal"
      navItems={STUDENT_NAV_ITEMS}
    >
      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Target Exam Pill */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-cyan-950 p-5 text-white shadow-sm">
        <div>
          <span className="inline-flex items-center rounded-full bg-cyan-500/20 px-3 py-0.5 text-xs font-semibold text-cyan-300">
            Target Exam: {EXAM_LABELS[user?.targetExam] || 'JEE Main'}
          </span>
          <h2 className="mt-1.5 text-lg font-bold">Distraction-Free NTA CBT Practice</h2>
        </div>
        <Link
          to="/student/tests"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 px-4 py-2.5 text-xs font-semibold text-white hover:from-blue-600 hover:to-cyan-600"
        >
          <ClipboardList className="h-4 w-4" />
          Browse My Test Series
        </Link>
      </div>

      {/* 4 Summary Cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
            <span>Tests Attempted</span>
            <CheckCircle2 className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? '—' : testsAttempted}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
            <span>Average Score</span>
            <TrendingUp className="h-4 w-4 text-cyan-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-blue-700">
            {loading ? '—' : avgScore}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
            <span>Best Score</span>
            <Award className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? '—' : bestScore}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
            <span>Overall Accuracy</span>
            <Target className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">
            {loading ? '—' : `${avgAccuracy}%`}
          </p>
        </div>
      </div>

      {/* Score Trend + Active/Upcoming Live Tests */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-cyan-600" />
            <h3 className="text-base font-bold text-slate-900">Score Trend</h3>
          </div>

          {chartData.length === 0 ? (
            <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
              Complete a test to see your score trend chart.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0891b2" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#0891b2" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#0284c7"
                    strokeWidth={2.5}
                    fill="url(#scoreGrad)"
                    name="Score"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Active &amp; Upcoming Tests</h3>
            <Link to="/student/tests" className="text-xs font-semibold text-blue-600">
              View all
            </Link>
          </div>

          {loading ? (
            <p className="text-sm text-slate-500">Loading tests...</p>
          ) : activeTests.length === 0 ? (
            <p className="text-sm text-slate-500">
              No tests are live right now. Spectrum Career Institute, Giridih will publish upcoming tests soon.
            </p>
          ) : (
            <div className="space-y-3">
              {activeTests.slice(0, 4).map((t) => (
                <div
                  key={t._id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <p className="text-sm font-semibold text-slate-900 line-clamp-1">{t.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {getExamLabel(t.exam)} • {t.questionCount} Qs • {t.durationMinutes} mins
                  </p>
                  <div className="mt-2.5">
                    {t.isUpcoming ? (
                      <span className="text-xs font-semibold text-amber-700">
                        Starts{' '}
                        {new Date(t.startTime).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                        ,{' '}
                        {new Date(t.startTime).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-3">
                        {t.latestAttempt?.status === 'submitted' ? (
                          <>
                            <Link
                              to={`/student/results/${t.latestAttempt._id}`}
                              className="text-xs font-semibold text-emerald-700 hover:underline"
                            >
                              View Result ({t.latestAttempt.score}/{t.totalMarks})
                            </Link>
                            {t.canReattempt ? (
                              <Link
                                to={`/exam/${t._id}/instructions`}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                              >
                                <Play className="h-3.5 w-3.5" />
                                Reattempt (Practice)
                              </Link>
                            ) : t.nextReattemptAt ? (
                              <span className="text-xs font-medium text-slate-500">
                                Reattempt after {new Date(t.nextReattemptAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            ) : null}
                          </>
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
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
