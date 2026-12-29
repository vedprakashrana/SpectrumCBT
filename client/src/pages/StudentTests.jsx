import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, BarChart2, Clock, Award, HelpCircle } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { STUDENT_NAV_ITEMS } from '../constants/studentNav';
import { apiRequest } from '../services/api';
import { getExamBadgeClass, getExamLabel } from '../utils/examBadge';

function formatCooldown(nextReattemptAt) {
  if (!nextReattemptAt) return '';
  const diffMs = new Date(nextReattemptAt).getTime() - Date.now();
  if (diffMs <= 0) return '0m';
  const totalMins = Math.ceil(diffMs / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

export default function StudentTests() {
  const [tests, setTests] = useState([]);
  const [category, setCategory] = useState('all');
  const [examFilter, setExamFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest('/student/tests')
      .then((data) => {
        if (active) setTests(data.tests || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load tests');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const byExam = examFilter ? tests.filter((t) => t.exam === examFilter) : tests;

  const liveTests = byExam.filter(
    (t) => !t.isUpcoming && t.latestAttempt?.status !== 'submitted'
  );
  const upcomingTests = byExam.filter((t) => t.isUpcoming);
  const pyqTests = byExam.filter((t) => t.testType === 'PYQ');
  const attemptedTests = byExam.filter((t) => t.latestAttempt?.status === 'submitted');

  const availableYears = useMemo(() => {
    const set = new Set(['2026', '2025', '2024']);
    for (const t of pyqTests) {
      if (t.year) set.add(String(t.year));
    }
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [pyqTests]);

  const visibleTests = useMemo(() => {
    let list = byExam;
    if (category === 'live') list = liveTests;
    else if (category === 'upcoming') list = upcomingTests;
    else if (category === 'pyq') {
      list = yearFilter ? pyqTests.filter((t) => String(t.year || '') === yearFilter) : pyqTests;
    } else if (category === 'attempted') list = attemptedTests;
    return list;
  }, [byExam, category, liveTests, upcomingTests, pyqTests, attemptedTests, yearFilter]);

  return (
    <DashboardLayout
      title="My Test Series"
      subtitle="Official NTA-pattern Mock Tests & PYQ Papers — Spectrum Career Institute, Giridih"
      navItems={STUDENT_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Category & Exam Filters */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          {[
            { id: 'all', label: `All (${byExam.length})` },
            { id: 'live', label: `Live Tests (${liveTests.length})` },
            { id: 'upcoming', label: `Upcoming (${upcomingTests.length})` },
            { id: 'pyq', label: `PYQ Papers (${pyqTests.length})` },
            { id: 'attempted', label: `Attempted (${attemptedTests.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setCategory(tab.id);
                if (tab.id !== 'pyq') setYearFilter('');
              }}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                category === tab.id
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {category === 'pyq' && (
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs"
            >
              <option value="">All Years</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          )}

          <div className="flex flex-wrap gap-1.5">
            {[
              { label: 'All Exams', value: '' },
              { label: 'JEE Main', value: 'JEE_MAIN' },
              { label: 'JEE Advanced', value: 'JEE_ADVANCED' },
              { label: 'NEET', value: 'NEET' },
            ].map((tab) => (
              <button
                key={tab.label}
                type="button"
                onClick={() => setExamFilter(tab.value)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                  examFilter === tab.value
                    ? 'bg-[#0f3460] text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading published tests...
        </div>
      ) : visibleTests.length === 0 ? (
        <div className="rounded-xl border border-dashed border-cyan-300 bg-white p-10 text-center text-sm text-slate-500">
          No tests are live right now. Spectrum Career Institute, Giridih will publish upcoming tests soon.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {visibleTests.map((t) => {
            const latest = t.latestAttempt;
            const isAttempted = latest?.status === 'submitted';
            const isLocked = latest?.status === 'in_progress';
            const isUpcoming = Boolean(t.isUpcoming);

            return (
              <div
                key={t._id}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all hover:shadow-md"
              >
                {/* White Card Body */}
                <div className="p-5 space-y-3.5">
                  {/* Top Badges Row */}
                  <div className="flex flex-wrap items-center gap-2">
                    {isAttempted ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                        ATTEMPTED
                      </span>
                    ) : isUpcoming ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
                        UPCOMING
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-600">
                        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                        LIVE
                      </span>
                    )}

                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getExamBadgeClass(t.exam)}`}
                    >
                      {getExamLabel(t.exam)}
                    </span>

                    {t.testType === 'PYQ' && (
                      <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        PYQ{t.year ? ` ${t.year}` : ''}
                      </span>
                    )}
                  </div>

                  {/* Paper Title */}
                  <div>
                    <h3 className="text-base font-bold leading-snug text-slate-900">{t.title}</h3>
                    {t.shift && (
                      <p className="mt-0.5 text-xs font-medium text-slate-500">{t.shift}</p>
                    )}
                  </div>

                  {/* Metadata Row */}
                  <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <HelpCircle className="h-3.5 w-3.5 text-blue-600" />
                      {t.questionCount} Qs
                    </span>
                    <span className="text-slate-300">•</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-cyan-600" />
                      {t.durationMinutes} Minutes
                    </span>
                    <span className="text-slate-300">•</span>
                    <span className="inline-flex items-center gap-1">
                      <Award className="h-3.5 w-3.5 text-amber-500" />
                      {t.totalMarks} Marks
                    </span>
                  </div>
                </div>

                {/* Bottom Action Strip */}
                <div className="border-t border-blue-100 bg-blue-50/80 p-3.5">
                  {isUpcoming ? (
                    <button
                      type="button"
                      disabled
                      className="w-full cursor-not-allowed rounded-lg bg-slate-200 py-2.5 text-xs font-semibold text-slate-600"
                    >
                      Starts on{' '}
                      {t.startTime
                        ? new Date(t.startTime).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : 'Schedule'}
                    </button>
                  ) : isAttempted ? (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Link
                        to={`/student/results/${latest._id}`}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                      >
                        <BarChart2 className="h-4 w-4 shrink-0" />
                        <span>View Result ({latest.score}/{t.totalMarks})</span>
                      </Link>
                      {t.canReattempt ? (
                        <Link
                          to={`/exam/${t._id}/instructions`}
                          className="flex items-center justify-center gap-1 rounded-lg border border-blue-200 bg-white px-3 py-2.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"
                        >
                          <Play className="h-3.5 w-3.5 shrink-0" />
                          <span>Reattempt (Practice)</span>
                        </Link>
                      ) : t.nextReattemptAt ? (
                        <span className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-500">
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                          <span>Reattempt in {formatCooldown(t.nextReattemptAt)}</span>
                        </span>
                      ) : null}
                    </div>
                  ) : isLocked ? (
                    <button
                      type="button"
                      disabled
                      className="w-full cursor-not-allowed rounded-lg bg-slate-200 py-2.5 text-xs font-semibold text-slate-600"
                    >
                      Attempt Locked
                    </button>
                  ) : (
                    <Link
                      to={`/exam/${t._id}/instructions`}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700"
                    >
                      <Play className="h-4 w-4" />
                      Start Test
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}
