import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Play,
  BarChart2,
  Clock,
  Award,
  HelpCircle,
  Layers,
  ArrowLeft,
  ChevronRight,
  FolderOpen,
  Lock,
  CheckCircle2,
  X,
  Sparkles,
} from 'lucide-react';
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

function getSeriesTypeLabel(seriesType) {
  if (seriesType === 'PYQ') return 'PYQ';
  if (seriesType === 'CUSTOM') return 'Custom';
  return 'Full Length';
}

function getSeriesTypeBadgeClass(seriesType) {
  if (seriesType === 'PYQ') {
    return 'border border-amber-200 bg-amber-50 text-amber-800';
  }
  if (seriesType === 'CUSTOM') {
    return 'border border-slate-200 bg-slate-100 text-slate-700';
  }
  return 'border border-cyan-200 bg-cyan-50 text-cyan-800';
}

export default function StudentTests() {
  const [seriesList, setSeriesList] = useState([]);
  const [selectedSeriesId, setSelectedSeriesId] = useState(null);
  const [category, setCategory] = useState('all');
  const [examFilter, setExamFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [enrollingId, setEnrollingId] = useState(null);
  const [paidModalSeries, setPaidModalSeries] = useState(null);

  const handleEnrollFree = async (series) => {
    if (enrollingId) return;
    setEnrollingId(series._id);
    setError('');
    try {
      await apiRequest(`/student/test-series/${series._id}/enroll`, { method: 'POST' });
      setSeriesList((prev) =>
        prev.map((s) => (s._id === series._id ? { ...s, isEnrolled: true } : s))
      );
    } catch (err) {
      setError(err.message || 'Failed to enroll');
    } finally {
      setEnrollingId(null);
    }
  };

  useEffect(() => {
    let active = true;
    apiRequest('/student/test-series')
      .then((data) => {
        if (active) setSeriesList(data.series || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load test series');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Flatten all tests inside published series (filtered by exam) for top status counts
  const seriesByExam = useMemo(
    () => (examFilter ? seriesList.filter((s) => s.exam === examFilter) : seriesList),
    [seriesList, examFilter]
  );

  const selectedSeries = useMemo(
    () => seriesList.find((s) => String(s._id) === String(selectedSeriesId)) || null,
    [seriesList, selectedSeriesId]
  );

  const activeScopeTests = useMemo(() => {
    if (selectedSeries) return selectedSeries.tests || [];
    const seen = new Set();
    const list = [];
    for (const s of seriesByExam) {
      for (const t of s.tests || []) {
        if (!seen.has(String(t._id))) {
          seen.add(String(t._id));
          list.push(t);
        }
      }
    }
    return list;
  }, [seriesByExam, selectedSeries]);

  const liveCount = activeScopeTests.filter(
    (t) => !t.isUpcoming && t.latestAttempt?.status !== 'submitted'
  ).length;
  const upcomingCount = activeScopeTests.filter((t) => t.isUpcoming).length;
  const pyqTests = activeScopeTests.filter((t) => t.testType === 'PYQ');
  const attemptedCount = activeScopeTests.filter(
    (t) => t.latestAttempt?.status === 'submitted'
  ).length;

  const availableYears = useMemo(() => {
    const set = new Set(['2026', '2025', '2024']);
    for (const t of pyqTests) {
      if (t.year) set.add(String(t.year));
    }
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [pyqTests]);

  const filterTestsByTab = (tests) => {
    if (category === 'live') {
      return tests.filter((t) => !t.isUpcoming && t.latestAttempt?.status !== 'submitted');
    }
    if (category === 'upcoming') {
      return tests.filter((t) => t.isUpcoming);
    }
    if (category === 'pyq') {
      const pyqs = tests.filter((t) => t.testType === 'PYQ');
      return yearFilter ? pyqs.filter((t) => String(t.year || '') === yearFilter) : pyqs;
    }
    if (category === 'attempted') {
      return tests.filter((t) => t.latestAttempt?.status === 'submitted');
    }
    return tests;
  };

  const visibleSeriesCards = useMemo(() => {
    return seriesByExam
      .map((s) => {
        const allTests = s.tests || [];
        const matchingTests = filterTestsByTab(allTests);
        const sLive = allTests.filter(
          (t) => !t.isUpcoming && t.latestAttempt?.status !== 'submitted'
        ).length;
        const sUpcoming = allTests.filter((t) => t.isUpcoming).length;
        const sAttempted = allTests.filter(
          (t) => t.latestAttempt?.status === 'submitted'
        ).length;
        return {
          ...s,
          matchingTests,
          totalTests: allTests.length,
          liveCount: sLive,
          upcomingCount: sUpcoming,
          attemptedCount: sAttempted,
        };
      })
      .filter((s) => {
        if (category === 'all') return s.totalTests > 0;
        if (category === 'pyq') return s.seriesType === 'PYQ' || s.matchingTests.length > 0;
        return s.matchingTests.length > 0;
      });
  }, [seriesByExam, category, yearFilter]);

  const visibleTestsInSelectedSeries = useMemo(() => {
    if (!selectedSeries) return [];
    return filterTestsByTab(selectedSeries.tests || []);
  }, [selectedSeries, category, yearFilter]);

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

      {/* Breadcrumb & Series Header when inside a Playlist */}
      {selectedSeries && (
        <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <button
            type="button"
            onClick={() => setSelectedSeriesId(null)}
            className="mb-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Series
          </button>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getExamBadgeClass(
                    selectedSeries.exam
                  )}`}
                >
                  {getExamLabel(selectedSeries.exam)}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getSeriesTypeBadgeClass(
                    selectedSeries.seriesType
                  )}`}
                >
                  {getSeriesTypeLabel(selectedSeries.seriesType)}
                </span>
              </div>
              <h2 className="text-xl font-bold text-slate-900">{selectedSeries.title}</h2>
              {selectedSeries.description && (
                <p className="mt-1 text-sm text-slate-600">{selectedSeries.description}</p>
              )}
            </div>
            <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-2 text-right">
              <p className="text-xs font-medium text-slate-500">Total Papers</p>
              <p className="text-lg font-bold text-blue-700">
                {(selectedSeries.tests || []).length}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Category & Exam Filters */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          {[
            { id: 'all', label: `All (${activeScopeTests.length})` },
            { id: 'live', label: `Live Tests (${liveCount})` },
            { id: 'upcoming', label: `Upcoming (${upcomingCount})` },
            { id: 'pyq', label: `PYQ Papers (${pyqTests.length})` },
            { id: 'attempted', label: `Attempted (${attemptedCount})` },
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
                onClick={() => {
                  setExamFilter(tab.value);
                  if (selectedSeries && tab.value && selectedSeries.exam !== tab.value) {
                    setSelectedSeriesId(null);
                  }
                }}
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
          Loading test series...
        </div>
      ) : !selectedSeries ? (
        /* Top-Level Playlist Cards Grid */
        visibleSeriesCards.length === 0 ? (
          <div className="rounded-xl border border-dashed border-cyan-300 bg-white p-10 text-center text-sm text-slate-500">
            No test series match the selected filter. Spectrum Career Institute, Giridih will publish upcoming tests soon.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {visibleSeriesCards.map((series) => {
              const isPaid = series.accessType === 'PAID';
              const isEnrolled = Boolean(series.isEnrolled);
              const handleCardAction = () => {
                if (isEnrolled) {
                  setSelectedSeriesId(series._id);
                } else if (isPaid) {
                  setPaidModalSeries(series);
                } else {
                  handleEnrollFree(series);
                }
              };

              return (
              <div
                key={series._id}
                onClick={() => {
                  if (isEnrolled) setSelectedSeriesId(series._id);
                  else if (isPaid) setPaidModalSeries(series);
                }}
                className={`group flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all hover:border-blue-300 hover:shadow-md ${
                  isEnrolled || isPaid ? 'cursor-pointer' : ''
                }`}
              >
                {/* 16:9 Thumbnail */}
                <div className="relative aspect-video w-full overflow-hidden bg-gradient-to-br from-slate-900 via-blue-950 to-cyan-900">
                  {series.thumbnailUrl ? (
                    <img
                      src={series.thumbnailUrl}
                      alt={series.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center px-4 text-center text-white/90">
                      <Layers className="mb-1.5 h-8 w-8 text-cyan-300" />
                      <span className="text-xs font-bold tracking-wide uppercase text-cyan-200">
                        Spectrum CBT • {getExamLabel(series.exam)}
                      </span>
                    </div>
                  )}

                  {/* Pricing / Enrollment Pill overlay */}
                  <div className="absolute right-3 top-3 flex items-center gap-1.5">
                    {isEnrolled && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/95 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
                        <CheckCircle2 className="h-3 w-3" />
                        Enrolled
                      </span>
                    )}
                    {isPaid ? (
                      <span className="rounded-full bg-slate-900/90 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
                        ₹{series.price || 0}
                        {series.originalPrice > (series.price || 0) && (
                          <span className="ml-1.5 text-[10px] font-normal text-slate-300 line-through">
                            ₹{series.originalPrice}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-500/95 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
                        FREE
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-3.5 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getExamBadgeClass(
                          series.exam
                        )}`}
                      >
                        {getExamLabel(series.exam)}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getSeriesTypeBadgeClass(
                          series.seriesType
                        )}`}
                      >
                        {getSeriesTypeLabel(series.seriesType)}
                      </span>
                    </div>

                    {series.liveCount > 0 ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-600">
                        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                        {series.liveCount} LIVE
                      </span>
                    ) : series.upcomingCount > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
                        {series.upcomingCount} UPCOMING
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                        COMPLETED
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-base font-bold leading-snug text-slate-900 group-hover:text-blue-700">
                      {series.title}
                    </h3>
                    {series.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                        {series.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5 text-blue-600" />
                      {category === 'all'
                        ? `${series.totalTests} Tests`
                        : `${series.matchingTests.length} of ${series.totalTests} Tests`}
                    </span>
                    {series.attemptedCount > 0 && (
                      <>
                        <span className="text-slate-300">•</span>
                        <span className="text-emerald-700">
                          {series.attemptedCount} Attempted
                        </span>
                      </>
                    )}
                    {series.upcomingCount > 0 && (
                      <>
                        <span className="text-slate-300">•</span>
                        <span className="text-amber-700">
                          {series.upcomingCount} Upcoming
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="border-t border-blue-100 bg-blue-50/80 p-3.5">
                  {isEnrolled ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedSeriesId(series._id);
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700"
                    >
                      <FolderOpen className="h-4 w-4" />
                      Enrolled • Open Series
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  ) : isPaid ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCardAction();
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-600 py-2.5 text-xs font-bold text-white transition hover:from-blue-700 hover:to-cyan-700"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Buy / Enroll Now — ₹{series.price || 0}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={enrollingId === series._id}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCardAction();
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {enrollingId === series._id ? 'Enrolling...' : 'Enroll Free'}
                    </button>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        )
      ) : /* Selected Playlist Detail View */
      visibleTestsInSelectedSeries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-cyan-300 bg-white p-10 text-center text-sm text-slate-500">
          No tests in this series match the selected status filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {visibleTestsInSelectedSeries.map((t) => {
            const latest = t.latestAttempt;
            const isAttempted = latest?.status === 'submitted';
            const isLocked = latest?.status === 'in_progress';
            const isUpcoming = Boolean(t.isUpcoming);

            return (
              <div
                key={t._id}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all hover:shadow-md"
              >
                <div className="space-y-3.5 p-5">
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
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getExamBadgeClass(
                        t.exam
                      )}`}
                    >
                      {getExamLabel(t.exam)}
                    </span>

                    {t.testType === 'PYQ' && (
                      <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        PYQ{t.year ? ` ${t.year}` : ''}
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-base font-bold leading-snug text-slate-900">{t.title}</h3>
                    {t.shift && (
                      <p className="mt-0.5 text-xs font-medium text-slate-500">{t.shift}</p>
                    )}
                  </div>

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

      {/* Paid Test Series Unlock Modal */}
      {paidModalSeries && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-slate-900">
                <Lock className="h-5 w-5 text-blue-600" />
                <h2 className="text-base font-bold">Unlock Paid Test Series</h2>
              </div>
              <button
                type="button"
                onClick={() => setPaidModalSeries(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-bold text-slate-900">{paidModalSeries.title}</p>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-extrabold text-blue-700">
                  ₹{paidModalSeries.price || 0}
                </span>
                {paidModalSeries.originalPrice > (paidModalSeries.price || 0) && (
                  <span className="text-sm text-slate-400 line-through">
                    ₹{paidModalSeries.originalPrice}
                  </span>
                )}
              </div>
              <p className="rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-xs leading-relaxed text-slate-700">
                To unlock this test series, please complete fee payment at{' '}
                <strong>Spectrum Career Institute, Giridih</strong> or share your registered
                email with the faculty/admin team. Once approved, this series will unlock
                automatically in your portal.
              </p>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setPaidModalSeries(null)}
                className="rounded-xl bg-slate-900 px-5 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
