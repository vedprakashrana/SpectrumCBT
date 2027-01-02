import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Radio,
  CalendarClock,
  Activity,
  Database,
  FileEdit,
  FileSpreadsheet,
  FileUp,
  PlusCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Trophy,
  Eye,
  X,
  Search,
  ShieldCheck,
  Crown,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { ADMIN_NAV_ITEMS } from '../constants/adminNav';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { getExamBadgeClass, getExamLabel } from '../utils/examBadge';

const LIFECYCLE_BADGE = {
  live: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
  upcoming: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200',
  draft: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200',
  completed: 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200',
};

const LIFECYCLE_LABEL = {
  live: 'Live',
  upcoming: 'Upcoming',
  draft: 'Draft',
  completed: 'Completed',
};

export default function AdminDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState({
    totalStudents: 0,
    totalTests: 0,
    publishedTests: 0,
    liveTests: 0,
    upcomingTests: 0,
    draftTests: 0,
    completedTests: 0,
    totalQuestions: 0,
    totalAttempts: 0,
  });
  const [tests, setTests] = useState([]);
  const [recentAttempts, setRecentAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Test Series Overview filters
  const [activeTab, setActiveTab] = useState('all');
  const [examFilter, setExamFilter] = useState('');

  // Registered Students Modal
  const [showStudentsModal, setShowStudentsModal] = useState(false);
  const [students, setStudents] = useState([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentsError, setStudentsError] = useState('');
  const [studentExamFilter, setStudentExamFilter] = useState('');
  const [studentSearch, setStudentSearch] = useState('');

  // Student Entitlements Modal
  const [entitlementModalOpen, setEntitlementModalOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [entitlementCatalog, setEntitlementCatalog] = useState({ paidSeries: [], paidNotes: [] });
  const [entitlementDetails, setEntitlementDetails] = useState(null);
  const [entitlementForm, setEntitlementForm] = useState({
    customPractice: false,
    paidNotes: false,
    paidNotePlaylistIds: [],
    paidTestSeries: false,
    paidTestSeriesIds: [],
    expiresAt: '',
    notes: '',
  });
  const [entitlementLoading, setEntitlementLoading] = useState(false);
  const [entitlementSaving, setEntitlementSaving] = useState(false);
  const [entitlementFeedback, setEntitlementFeedback] = useState({ type: '', text: '' });

  // Student Accounts & Premium Overview
  const [accountsSummary, setAccountsSummary] = useState({
    totalAccounts: 0,
    premiumCount: 0,
    freeCount: 0,
    expiringSoonCount: 0,
  });
  const [accounts, setAccounts] = useState([]);
  const [accountsPagination, setAccountsPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] = useState('');
  const [accountFilters, setAccountFilters] = useState({
    search: '',
    plan: 'all',
    source: 'all',
    capability: 'all',
    page: 1,
  });

  // Premium Pricing & Offers (Custom Practice)
  const [pricingForm, setPricingForm] = useState({
    priceInr: 99,
    compareAtPriceInr: '',
    offerLabel: '',
    offerEndsAt: '',
    isEnabled: true,
    reason: '',
  });
  const [pricingSaving, setPricingSaving] = useState(false);
  const [pricingFeedback, setPricingFeedback] = useState({ type: '', text: '' });

  const loadPricingConfig = async () => {
    try {
      const data = await apiRequest('/admin/practice/config');
      if (data?.config) {
        const c = data.config;
        setPricingForm({
          priceInr: c.priceInr ?? 99,
          compareAtPriceInr: c.compareAtPriceInr ?? '',
          offerLabel: c.offerLabel || '',
          offerEndsAt: c.offerEndsAt ? new Date(c.offerEndsAt).toISOString().slice(0, 10) : '',
          isEnabled: c.isEnabled !== false,
          reason: '',
        });
      }
    } catch {
      // keep defaults
    }
  };

  const handleSavePricing = async (e) => {
    e.preventDefault();
    if (pricingSaving) return;
    setPricingSaving(true);
    setPricingFeedback({ type: '', text: '' });
    try {
      const data = await apiRequest('/admin/practice/config', {
        method: 'PUT',
        body: JSON.stringify({
          priceInr: Number(pricingForm.priceInr) || 99,
          compareAtPriceInr:
            pricingForm.compareAtPriceInr === '' || pricingForm.compareAtPriceInr === null
              ? null
              : Number(pricingForm.compareAtPriceInr),
          offerLabel: pricingForm.offerLabel || '',
          offerEndsAt: pricingForm.offerEndsAt || null,
          isEnabled: Boolean(pricingForm.isEnabled),
          reason: pricingForm.reason || '',
        }),
      });
      if (data?.config) {
        const c = data.config;
        setPricingForm({
          priceInr: c.priceInr ?? 99,
          compareAtPriceInr: c.compareAtPriceInr ?? '',
          offerLabel: c.offerLabel || '',
          offerEndsAt: c.offerEndsAt ? new Date(c.offerEndsAt).toISOString().slice(0, 10) : '',
          isEnabled: c.isEnabled !== false,
          reason: '',
        });
      }
      setPricingFeedback({ type: 'success', text: 'Premium pricing & offer saved!' });
    } catch (err) {
      setPricingFeedback({
        type: 'error',
        text: err.message || 'Failed to save pricing',
      });
    } finally {
      setPricingSaving(false);
    }
  };

  const loadAccounts = async (filters = accountFilters) => {
    setAccountsLoading(true);
    setAccountsError('');
    try {
      const params = new URLSearchParams({
        page: String(filters.page || 1),
        limit: '10',
        plan: filters.plan || 'all',
        source: filters.source || 'all',
        capability: filters.capability || 'all',
      });
      if (filters.search?.trim()) {
        params.set('search', filters.search.trim());
      }
      const data = await apiRequest(`/admin/students?${params.toString()}`);
      setAccountsSummary(
        data.summary || {
          totalAccounts: 0,
          premiumCount: 0,
          freeCount: 0,
          expiringSoonCount: 0,
        }
      );
      setAccounts(data.students || []);
      setAccountsPagination(
        data.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 }
      );
    } catch (err) {
      setAccountsError(err.message || 'Failed to load student accounts');
    } finally {
      setAccountsLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadAccounts(accountFilters);
    }, accountFilters.search ? 250 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountFilters]);

  const openEntitlementModal = async (student) => {
    setSelectedStudent(student);
    setEntitlementModalOpen(true);
    setEntitlementLoading(true);
    setEntitlementFeedback({ type: '', text: '' });
    try {
      const [catalogRes, entRes] = await Promise.all([
        apiRequest('/admin/entitlements/catalog'),
        apiRequest(`/admin/entitlements/${student._id}`),
      ]);
      setEntitlementCatalog({
        paidSeries: catalogRes.paidSeries || [],
        paidNotes: catalogRes.paidNotes || [],
      });
      const ent = entRes.entitlements || {};
      setEntitlementDetails(ent);
      const grant = ent.adminGrant || {};
      const expStr = grant.expiresAt
        ? new Date(grant.expiresAt).toISOString().slice(0, 10)
        : '';
      setEntitlementForm({
        customPractice: Boolean(grant.customPractice),
        paidNotes: Boolean(grant.paidNotes),
        paidNotePlaylistIds: grant.paidNotePlaylistIds || [],
        paidTestSeries: Boolean(grant.paidTestSeries),
        paidTestSeriesIds: grant.paidTestSeriesIds || [],
        expiresAt: expStr,
        notes: grant.notes || '',
      });
    } catch (err) {
      setEntitlementFeedback({
        type: 'error',
        text: err.message || 'Failed to load student entitlements',
      });
    } finally {
      setEntitlementLoading(false);
    }
  };

  const handleSaveEntitlements = async (e) => {
    e.preventDefault();
    if (!selectedStudent || entitlementSaving) return;
    setEntitlementSaving(true);
    setEntitlementFeedback({ type: '', text: '' });
    try {
      const res = await apiRequest(`/admin/entitlements/${selectedStudent._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...entitlementForm,
          reason: entitlementForm.notes || 'Admin grant/update',
          expiresAt: entitlementForm.expiresAt || null,
        }),
      });
      setEntitlementDetails(res.entitlements);
      setStudents((prev) =>
        prev.map((s) =>
          s._id === selectedStudent._id ? { ...s, entitlements: res.entitlements } : s
        )
      );
      loadAccounts(accountFilters);
      setEntitlementFeedback({
        type: 'success',
        text: res.message || 'Entitlements saved successfully',
      });
    } catch (err) {
      setEntitlementFeedback({
        type: 'error',
        text: err.message || 'Failed to save entitlements',
      });
    } finally {
      setEntitlementSaving(false);
    }
  };

  const handleRevokeEntitlements = async () => {
    if (!selectedStudent || entitlementSaving) return;
    setEntitlementSaving(true);
    setEntitlementFeedback({ type: '', text: '' });
    try {
      const res = await apiRequest(`/admin/entitlements/${selectedStudent._id}/revoke`, {
        method: 'POST',
        body: JSON.stringify({
          reason: entitlementForm.notes || 'Admin revoked access',
        }),
      });
      setEntitlementDetails(res.entitlements);
      setEntitlementForm({
        customPractice: false,
        paidNotes: false,
        paidNotePlaylistIds: [],
        paidTestSeries: false,
        paidTestSeriesIds: [],
        expiresAt: '',
        notes: '',
      });
      setStudents((prev) =>
        prev.map((s) =>
          s._id === selectedStudent._id ? { ...s, entitlements: res.entitlements } : s
        )
      );
      loadAccounts(accountFilters);
      setEntitlementFeedback({
        type: 'success',
        text: res.message || 'Admin access revoked',
      });
    } catch (err) {
      setEntitlementFeedback({
        type: 'error',
        text: err.message || 'Failed to revoke entitlements',
      });
    } finally {
      setEntitlementSaving(false);
    }
  };

  const openStudentsModal = async () => {
    setShowStudentsModal(true);
    setStudentsLoading(true);
    setStudentsError('');
    try {
      const data = await apiRequest('/admin/students');
      setStudents(data.students || []);
    } catch (err) {
      setStudentsError(err.message || 'Failed to load students');
    } finally {
      setStudentsLoading(false);
    }
  };

  useEffect(() => {
    loadPricingConfig();
    let active = true;
    apiRequest('/admin/dashboard-stats')
      .then((data) => {
        if (!active) return;
        setStats(data.stats || {});
        setTests(data.tests || []);
        setRecentAttempts(data.recentAttempts || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load stats');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const statCards = [
    {
      label: 'Total Students',
      subtitle: `${accountsSummary.premiumCount} Premium • ${accountsSummary.freeCount} Free`,
      value: stats.totalStudents,
      icon: Users,
      iconStyle: 'bg-blue-50 text-blue-600 ring-blue-100',
      onClick: () => {
        document.getElementById('accounts-overview')?.scrollIntoView({ behavior: 'smooth' });
      },
    },
    {
      label: 'Live Tests',
      subtitle: 'Active right now for students',
      value: stats.liveTests,
      icon: Radio,
      iconStyle: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
    },
    {
      label: 'Upcoming Tests',
      subtitle: 'Scheduled for future',
      value: stats.upcomingTests,
      icon: CalendarClock,
      iconStyle: 'bg-amber-50 text-amber-600 ring-amber-100',
    },
    {
      label: 'Total Attempts',
      subtitle: 'Submitted exam scripts',
      value: stats.totalAttempts,
      icon: Activity,
      iconStyle: 'bg-cyan-50 text-cyan-600 ring-cyan-100',
    },
  ];

  const byExam = examFilter ? tests.filter((t) => t.exam === examFilter) : tests;

  const tabCounts = {
    all: byExam.length,
    live: byExam.filter((t) => t.lifecycleStatus === 'live').length,
    upcoming: byExam.filter((t) => t.lifecycleStatus === 'upcoming').length,
    draft: byExam.filter((t) => t.lifecycleStatus === 'draft').length,
    completed: byExam.filter((t) => t.lifecycleStatus === 'completed').length,
  };

  const visibleTests =
    activeTab === 'all'
      ? byExam
      : byExam.filter((t) => t.lifecycleStatus === activeTab);

  const emptyOverviewText =
    activeTab === 'live'
      ? 'No live tests right now. Use JSON Importer, Import PDF, or Create Test to publish one.'
      : activeTab === 'upcoming'
        ? 'No upcoming tests scheduled.'
        : activeTab === 'draft'
          ? 'No draft tests awaiting review.'
          : activeTab === 'completed'
            ? 'No completed or archived tests yet.'
            : 'No tests created yet. Use JSON Importer, Import PDF, or Create Test to publish one.';

  return (
    <DashboardLayout
      title="Admin Control Center"
      subtitle={`Signed in as ${user?.name || 'Admin'} (${user?.email || ''})`}
      navItems={ADMIN_NAV_ITEMS}
    >
      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Hero Banner & Quick Actions */}
      <div className="mb-6 flex flex-col justify-between gap-5 rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 p-6 text-white shadow-lg lg:flex-row lg:items-center">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/20 px-3 py-0.5 text-xs font-semibold text-cyan-300 ring-1 ring-inset ring-cyan-400/30">
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Official Test Series Manager
          </span>
          <h2 className="mt-2.5 text-xl font-bold sm:text-2xl">
            Import &amp; Publish NTA-Grade Mock Tests
          </h2>
          <p className="mt-1.5 text-sm text-slate-300">
            Upload any JEE Main, JEE Advanced, or NEET test (Full Mock, Part Test, Chapter Test, or PYQ) via JSON, import from PDF, or build manually.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            to="/admin/json-importer"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 px-5 py-3 text-sm font-semibold text-white shadow-md transition hover:from-blue-600 hover:to-cyan-600"
          >
            Import Test via JSON
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            to="/admin/create-test"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-slate-900 shadow-md transition hover:bg-slate-100"
          >
            <PlusCircle className="h-4 w-4 text-blue-600" />
            Create Manual Test
          </Link>
          <Link
            to="/admin/import-pdf"
            className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
          >
            <FileUp className="h-4 w-4" />
            Import from PDF
          </Link>
        </div>
      </div>

      {/* Primary KPI Stat Cards */}
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          const isClickable = typeof card.onClick === 'function';
          return (
            <div
              key={card.label}
              onClick={card.onClick}
              role={isClickable ? 'button' : undefined}
              tabIndex={isClickable ? 0 : undefined}
              onKeyDown={
                isClickable
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        card.onClick();
                      }
                    }
                  : undefined
              }
              className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:border-blue-200 hover:shadow-md ${
                isClickable ? 'cursor-pointer ring-offset-2 focus:outline-none focus:ring-2 focus:ring-blue-500' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-500">{card.label}</p>
                  <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
                    {loading ? '—' : card.value}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">{card.subtitle}</p>
                </div>
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-xs ring-1 ring-inset ${card.iconStyle}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Subtle Secondary Row: Question Bank, Drafts & Student Entitlements */}
      <div className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Link
          to="/admin/questions"
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm shadow-xs transition hover:border-blue-200 hover:bg-slate-50/70"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Database className="h-4 w-4" />
            </span>
            <div>
              <p className="font-semibold text-slate-800">Question Bank</p>
              <p className="text-xs text-slate-500">Approved MCQs &amp; NVQs</p>
            </div>
          </div>
          <span className="text-lg font-bold text-slate-900">
            {loading ? '—' : stats.totalQuestions}
          </span>
        </Link>

        <Link
          to="/admin/tests"
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm shadow-xs transition hover:border-blue-200 hover:bg-slate-50/70"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <FileEdit className="h-4 w-4" />
            </span>
            <div>
              <p className="font-semibold text-slate-800">Draft Tests</p>
              <p className="text-xs text-slate-500">Awaiting review &amp; publish</p>
            </div>
          </div>
          <span className="text-lg font-bold text-slate-900">
            {loading ? '—' : stats.draftTests}
          </span>
        </Link>

        <button
          type="button"
          onClick={openStudentsModal}
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-left text-sm shadow-xs transition hover:border-blue-200 hover:bg-slate-50/70"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <p className="font-semibold text-slate-800">Student Entitlements</p>
              <p className="text-xs text-slate-500">Grant Practice, Notes &amp; Series</p>
            </div>
          </div>
          <span className="text-xs font-bold text-blue-600">Manage →</span>
        </button>
      </div>

      {/* Tabbed Test Series Overview */}
      <div className="mb-8 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">Test Series Overview</h3>
              <p className="text-xs text-slate-500">
                Real-time sync with Student Portal (Live, Upcoming, Drafts &amp; Completed)
              </p>
            </div>
            <Link
              to="/admin/tests"
              className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-cyan-600"
            >
              Manage All Tests
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {/* Lifecycle Tabs */}
            <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-slate-50 p-1">
              {[
                { id: 'all', label: `All (${tabCounts.all})` },
                { id: 'live', label: `Live Tests (${tabCounts.live})` },
                { id: 'upcoming', label: `Upcoming (${tabCounts.upcoming})` },
                { id: 'draft', label: `Drafts (${tabCounts.draft})` },
                { id: 'completed', label: `Completed (${tabCounts.completed})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === tab.id
                      ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Right-aligned Exam Filter Pills */}
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'All Exams', value: '' },
                { label: 'JEE Main', value: 'JEE_MAIN' },
                { label: 'JEE Advanced', value: 'JEE_ADVANCED' },
                { label: 'NEET', value: 'NEET' },
              ].map((pill) => (
                <button
                  key={pill.label}
                  type="button"
                  onClick={() => setExamFilter(pill.value)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                    examFilter === pill.value
                      ? 'bg-[#0f3460] text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-3">Test Title</th>
                <th className="px-6 py-3">Exam</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Schedule</th>
                <th className="px-6 py-3">Paper</th>
                <th className="px-6 py-3">Attempts</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-500">
                    Loading tests...
                  </td>
                </tr>
              ) : visibleTests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-slate-500">
                    {emptyOverviewText}
                  </td>
                </tr>
              ) : (
                visibleTests.map((t) => (
                  <tr key={t._id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-slate-900">{t.title}</p>
                      <p className="text-xs text-slate-500">{t.testType}</p>
                    </td>
                    <td className="px-6 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${getExamBadgeClass(t.exam)}`}
                      >
                        {getExamLabel(t.exam)}
                      </span>
                    </td>
                    <td className="px-6 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          LIFECYCLE_BADGE[t.lifecycleStatus]
                        }`}
                      >
                        {LIFECYCLE_LABEL[t.lifecycleStatus]}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                      {t.startTime || t.endTime ? (
                        <div>
                          {t.startTime && <p>Start: {new Date(t.startTime).toLocaleString()}</p>}
                          {t.endTime && <p>End: {new Date(t.endTime).toLocaleString()}</p>}
                        </div>
                      ) : (
                        'Always Open'
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                      {t.questionCount} Qs • {t.totalMarks} M • {t.durationMinutes}m
                    </td>
                    <td className="px-6 py-3.5 font-semibold text-slate-900">
                      {t.attemptCount}
                    </td>
                    <td className="px-6 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/admin/tests/${t._id}/review`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {t.lifecycleStatus === 'draft' ? 'Review / Publish' : 'Edit'}
                        </Link>
                        <Link
                          to={`/admin/tests?results=${t._id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-800 hover:bg-cyan-100"
                        >
                          <Trophy className="h-3.5 w-3.5" />
                          Results
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Test Attempts Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Recent Test Attempts</h3>
            <p className="text-xs text-slate-500">Latest student submissions across all exams</p>
          </div>
          <Link
            to="/admin/tests"
            className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-cyan-600"
          >
            View All Tests
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-3">Student</th>
                <th className="px-6 py-3">Test</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Score</th>
                <th className="px-6 py-3">Accuracy</th>
                <th className="px-6 py-3">Date / Time</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-500">
                    Loading recent attempts...
                  </td>
                </tr>
              ) : recentAttempts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-slate-500">
                    No test attempts yet. Publish a test to see student submissions here.
                  </td>
                </tr>
              ) : (
                recentAttempts.map((attempt) => {
                  const isSubmitted = attempt.status === 'submitted';
                  const scoreVal = Number(attempt.score ?? 0);
                  const scoreColor =
                    scoreVal < 0
                      ? 'text-red-600'
                      : scoreVal === 0
                        ? 'text-slate-600'
                        : 'text-emerald-700';
                  const timestamp = attempt.submittedAt || attempt.createdAt;

                  return (
                    <tr key={attempt._id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <p className="font-semibold text-slate-900">
                          {attempt.studentId?.name || 'Unknown'}
                        </p>
                        <p className="text-xs text-slate-500">{attempt.studentId?.email}</p>
                      </td>
                      <td className="px-6 py-3.5">
                        <p className="font-medium text-slate-800">
                          {attempt.testId?.title || 'Deleted Test'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {getExamLabel(attempt.testId?.exam)}
                        </p>
                      </td>
                      <td className="px-6 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            isSubmitted
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                              : 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200'
                          }`}
                        >
                          {isSubmitted ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {isSubmitted ? 'Submitted' : 'In Progress'}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 font-bold">
                        <span className={scoreColor}>{scoreVal}</span>
                        <span className="text-slate-400 font-medium">
                          {' '}
                          / {attempt.testId?.totalMarks || '—'}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 font-medium text-slate-700">
                        {attempt.accuracy}%
                      </td>
                      <td className="px-6 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                        {timestamp ? new Date(timestamp).toLocaleString() : '—'}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        {attempt.testId?._id ? (
                          <Link
                            to={`/admin/tests?results=${attempt.testId._id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:border-blue-300 hover:bg-blue-50"
                          >
                            View
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Premium Pricing & Offers Section */}
      <form
        id="premium-pricing"
        onSubmit={handleSavePricing}
        className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-200">
              <Crown className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Premium Pricing &amp; Offers (Custom Practice)
              </h3>
              <p className="text-xs text-slate-500">
                Live Razorpay orders read this exact DB price. Update for sales or festivals without redeploying.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {[
              { label: 'Reset ₹99', patch: { priceInr: 99, compareAtPriceInr: '', offerLabel: '', offerEndsAt: '' } },
              { label: '₹79 (20% Off)', patch: { priceInr: 79, compareAtPriceInr: 99, offerLabel: 'Limited Time' } },
              { label: '₹49 (Festival)', patch: { priceInr: 49, compareAtPriceInr: 99, offerLabel: 'Festival Offer' } },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setPricingForm((prev) => ({ ...prev, ...p.patch }))}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              >
                {p.label}
              </button>
            ))}
            <button
              type="submit"
              disabled={pricingSaving}
              className="rounded-xl bg-[#0f3460] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {pricingSaving ? 'Saving...' : 'Save Pricing'}
            </button>
          </div>
        </div>

        {pricingFeedback.text && (
          <div
            className={`rounded-xl border px-4 py-2 text-xs font-semibold ${
              pricingFeedback.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            {pricingFeedback.text}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Selling / Offer Price (₹)
            </label>
            <input
              type="number"
              min="1"
              max="50000"
              required
              value={pricingForm.priceInr}
              onChange={(e) => setPricingForm((prev) => ({ ...prev, priceInr: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Original MRP / Strike (₹)
            </label>
            <input
              type="number"
              min="1"
              max="100000"
              placeholder="Higher than price, e.g. 199"
              value={pricingForm.compareAtPriceInr}
              onChange={(e) =>
                setPricingForm((prev) => ({ ...prev, compareAtPriceInr: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Offer Label</label>
            <input
              type="text"
              maxLength={40}
              placeholder="Festival Offer"
              value={pricingForm.offerLabel}
              onChange={(e) => setPricingForm((prev) => ({ ...prev, offerLabel: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Offer Expiry</label>
            <input
              type="date"
              value={pricingForm.offerEndsAt}
              onChange={(e) => setPricingForm((prev) => ({ ...prev, offerEndsAt: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(pricingForm.isEnabled)}
                onChange={(e) =>
                  setPricingForm((prev) => ({ ...prev, isEnabled: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Enable Custom Practice
            </label>
          </div>
        </div>

        {pricingForm.compareAtPriceInr !== '' &&
          Number(pricingForm.compareAtPriceInr) <= Number(pricingForm.priceInr) && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
              Note: Original MRP (₹{pricingForm.compareAtPriceInr}) must be higher than Selling Price (₹{pricingForm.priceInr}) to show a strike-through discount.
            </p>
          )}
      </form>

      {/* Student Accounts & Premium Overview */}
      <div
        id="accounts-overview"
        className="mt-8 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden"
      >
        <div className="border-b border-slate-200 px-6 py-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Student Accounts &amp; Premium Overview
              </h3>
              <p className="text-xs text-slate-500">
                Monitor all registered student accounts, plans, active permissions, and manage access
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadAccounts(accountFilters)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Refresh
            </button>
          </div>

          {/* 4 Summary KPI Pills */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <p className="text-[11px] font-semibold text-slate-500">Total Accounts</p>
              <p className="mt-0.5 text-xl font-bold text-slate-900">
                {accountsSummary.totalAccounts}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5">
              <p className="text-[11px] font-semibold text-emerald-700">Premium Accounts</p>
              <p className="mt-0.5 text-xl font-bold text-emerald-800">
                {accountsSummary.premiumCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
              <p className="text-[11px] font-semibold text-slate-500">Free Accounts</p>
              <p className="mt-0.5 text-xl font-bold text-slate-700">
                {accountsSummary.freeCount}
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-3.5 py-2.5">
              <p className="text-[11px] font-semibold text-amber-800">Expiring Soon (7d)</p>
              <p className="mt-0.5 text-xl font-bold text-amber-900">
                {accountsSummary.expiringSoonCount}
              </p>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={accountFilters.search}
                onChange={(e) =>
                  setAccountFilters((prev) => ({ ...prev, search: e.target.value, page: 1 }))
                }
                placeholder="Search student name or email..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-700 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <select
              value={accountFilters.plan}
              onChange={(e) =>
                setAccountFilters((prev) => ({ ...prev, plan: e.target.value, page: 1 }))
              }
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="all">All Plans</option>
              <option value="premium">Premium</option>
              <option value="free">Free</option>
            </select>

            <select
              value={accountFilters.source}
              onChange={(e) =>
                setAccountFilters((prev) => ({ ...prev, source: e.target.value, page: 1 }))
              }
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="all">All Sources</option>
              <option value="razorpay">Razorpay</option>
              <option value="admin_grant">Admin Grant</option>
              <option value="none">None</option>
            </select>

            <select
              value={accountFilters.capability}
              onChange={(e) =>
                setAccountFilters((prev) => ({ ...prev, capability: e.target.value, page: 1 }))
              }
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="all">All Capabilities</option>
              <option value="customPractice">Custom Practice</option>
              <option value="paidNotes">Paid Notes</option>
              <option value="paidTestSeries">Paid Test Series</option>
            </select>
          </div>
        </div>

        {accountsError && (
          <div className="m-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
            {accountsError}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-3">Student</th>
                <th className="px-6 py-3">Plan &amp; Source</th>
                <th className="px-6 py-3">Active Permissions</th>
                <th className="px-6 py-3">Validity / Expiry</th>
                <th className="px-6 py-3">Last Transaction</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {accountsLoading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-slate-500">
                    Loading student accounts...
                  </td>
                </tr>
              ) : accounts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-slate-500">
                    No student accounts match the selected filters.
                  </td>
                </tr>
              ) : (
                accounts.map((acc) => {
                  const ent = acc.entitlements || {};
                  const caps = ent.capabilities || {};
                  const isPrem = Boolean(ent.isPremium);
                  const expDate = ent.expiresAt ? new Date(ent.expiresAt) : null;
                  const isExpiringSoon =
                    expDate &&
                    expDate.getTime() > Date.now() &&
                    expDate.getTime() - Date.now() <= 7 * 24 * 60 * 60 * 1000;
                  const tx = acc.lastTransaction;

                  return (
                    <tr key={acc._id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-slate-900">{acc.name}</p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              acc.targetExam === 'NEET'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {acc.targetExam === 'NEET' ? 'NEET' : 'JEE'}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                          <span>{acc.email}</span>
                          <span
                            className={`rounded px-1.5 py-0.2 text-[10px] font-semibold ${
                              acc.isVerified
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {acc.isVerified ? 'Verified' : 'Unverified'}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-3.5 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              isPrem
                                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                                : 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200'
                            }`}
                          >
                            {isPrem ? 'Premium' : 'Free'}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500">
                            {ent.sources?.length > 0
                              ? ent.sources
                                  .map((src) => (src === 'razorpay' ? 'Razorpay' : 'Admin Grant'))
                                  .join(' + ')
                              : 'none'}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-3.5">
                        {isPrem ? (
                          <div className="flex flex-wrap gap-1">
                            {caps.customPractice && (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
                                customPractice
                              </span>
                            )}
                            {caps.hasAnyPaidNotes && (
                              <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-[10px] font-bold text-cyan-800 ring-1 ring-inset ring-cyan-200">
                                paidNotes
                              </span>
                            )}
                            {caps.hasAnyPaidTestSeries && (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 ring-1 ring-inset ring-emerald-200">
                                paidTestSeries
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-6 py-3.5 text-xs whitespace-nowrap">
                        {expDate ? (
                          <span
                            className={`font-semibold ${
                              isExpiringSoon ? 'text-amber-700' : 'text-slate-700'
                            }`}
                          >
                            {expDate.toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                            {isExpiringSoon ? ' (Soon)' : ''}
                          </span>
                        ) : isPrem ? (
                          <span className="font-medium text-slate-500">No Expiry</span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-6 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                        {tx ? (
                          <div>
                            <p className="font-semibold text-slate-800">
                              ₹{tx.amount} • {tx.status}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {tx.razorpayPaymentId || tx.utrOrTxnId || tx.method}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-6 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEntitlementModal(acc)}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Manage Access
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {accountsPagination.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-6 py-3 text-xs text-slate-600">
            <span>
              Page <strong>{accountsPagination.page}</strong> of{' '}
              <strong>{accountsPagination.totalPages}</strong> ({accountsPagination.total} accounts)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={accountsPagination.page <= 1}
                onClick={() =>
                  setAccountFilters((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }))
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={accountsPagination.page >= accountsPagination.totalPages}
                onClick={() =>
                  setAccountFilters((prev) => ({
                    ...prev,
                    page: Math.min(accountsPagination.totalPages, prev.page + 1),
                  }))
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Registered Students Modal */}
      {showStudentsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setShowStudentsModal(false)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-100">
                  <Users className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Registered Students ({students.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Aspirants enrolled on Spectrum CBT (JEE &amp; NEET)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowStudentsModal(false)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-3">
              <div className="flex items-center gap-1.5">
                {[
                  { key: '', label: `All (${students.length})` },
                  {
                    key: 'JEE',
                    label: `JEE (${students.filter((s) => s.targetExam !== 'NEET').length})`,
                  },
                  {
                    key: 'NEET',
                    label: `NEET (${students.filter((s) => s.targetExam === 'NEET').length})`,
                  },
                ].map((pill) => (
                  <button
                    key={pill.key || 'all'}
                    type="button"
                    onClick={() => setStudentExamFilter(pill.key)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      studentExamFilter === pill.key
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search name or email..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-700 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto">
              {studentsLoading ? (
                <div className="px-6 py-12 text-center text-sm text-slate-500">
                  Loading registered students...
                </div>
              ) : studentsError ? (
                <div className="m-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {studentsError}
                </div>
              ) : (() => {
                  const q = studentSearch.trim().toLowerCase();
                  const filteredStudents = students.filter((s) => {
                    const isNeet = s.targetExam === 'NEET';
                    if (studentExamFilter === 'NEET' && !isNeet) return false;
                    if (studentExamFilter === 'JEE' && isNeet) return false;
                    if (
                      q &&
                      !s.name?.toLowerCase().includes(q) &&
                      !s.email?.toLowerCase().includes(q)
                    ) {
                      return false;
                    }
                    return true;
                  });

                  if (filteredStudents.length === 0) {
                    return (
                      <div className="px-6 py-12 text-center text-sm text-slate-500">
                        {students.length === 0
                          ? 'No students have registered yet.'
                          : 'No students match the selected filter.'}
                      </div>
                    );
                  }

                  return (
                    <table className="w-full text-left text-sm">
                      <thead className="sticky top-0 border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-6 py-3">#</th>
                          <th className="px-6 py-3">Student Name</th>
                          <th className="px-6 py-3">Exam</th>
                          <th className="px-6 py-3">Access</th>
                          <th className="px-6 py-3">Attempts</th>
                          <th className="px-6 py-3 text-right">Entitlements</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredStudents.map((s, idx) => {
                          const isNeet = s.targetExam === 'NEET';
                          const caps = s.entitlements?.capabilities || {};
                          const isPrem = Boolean(s.entitlements?.isPremium);
                          return (
                            <tr key={s._id} className="hover:bg-slate-50/70">
                              <td className="px-6 py-3.5 text-xs font-medium text-slate-400">
                                {idx + 1}
                              </td>
                              <td className="px-6 py-3.5">
                                <p className="font-semibold text-slate-900">{s.name}</p>
                                <p className="text-xs text-slate-500">{s.email}</p>
                              </td>
                              <td className="px-6 py-3.5">
                                <span
                                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                    isNeet
                                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                                      : 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200'
                                  }`}
                                >
                                  {isNeet ? 'NEET' : 'JEE'}
                                </span>
                              </td>
                              <td className="px-6 py-3.5">
                                {isPrem ? (
                                  <div className="flex flex-wrap gap-1">
                                    {caps.customPractice && (
                                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
                                        Practice
                                      </span>
                                    )}
                                    {caps.hasAnyPaidNotes && (
                                      <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-[10px] font-bold text-cyan-800 ring-1 ring-inset ring-cyan-200">
                                        Notes
                                      </span>
                                    )}
                                    {caps.hasAnyPaidTestSeries && (
                                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 ring-1 ring-inset ring-emerald-200">
                                        Series
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-xs font-medium text-slate-400">Free</span>
                                )}
                              </td>
                              <td className="px-6 py-3.5 font-medium text-slate-700">
                                {s.attemptCount || 0}
                              </td>
                              <td className="px-6 py-3.5 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => openEntitlementModal(s)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                                >
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                  Manage Access
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  );
                })()}
            </div>
          </div>
        </div>
      )}
      {/* Student Granular Entitlements Modal */}
      {entitlementModalOpen && selectedStudent && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          onClick={() => setEntitlementModalOpen(false)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-100">
                  <Crown className="h-5 w-5 text-amber-500" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Manage Entitlements — {selectedStudent.name}
                  </h3>
                  <p className="text-xs text-slate-500">{selectedStudent.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEntitlementModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEntitlements} className="flex-1 overflow-y-auto p-6 space-y-5">
              {entitlementFeedback.text && (
                <div
                  className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                    entitlementFeedback.type === 'error'
                      ? 'border-red-200 bg-red-50 text-red-700'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {entitlementFeedback.text}
                </div>
              )}

              {entitlementLoading ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  Loading entitlements...
                </p>
              ) : (
                <>
                  {entitlementDetails?.sources?.includes('razorpay') && (
                    <div className="rounded-xl border border-cyan-200 bg-cyan-50/70 px-4 py-2.5 text-xs text-cyan-900">
                      This student also has verified <strong>Razorpay</strong> purchases merged into their effective access.
                    </div>
                  )}

                  {/* Capability Toggles */}
                  <div className="space-y-3">
                    <label className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 cursor-pointer hover:bg-amber-50/70">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-900">Custom Practice Builder</p>
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            GRANTS PREMIUM STATUS
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Grants &ldquo;Premium Active&rdquo; status and unlocks Chapter-wise, Part-wise &amp; Custom Full Mock generator.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={entitlementForm.customPractice}
                        onChange={(e) =>
                          setEntitlementForm((prev) => ({
                            ...prev,
                            customPractice: e.target.checked,
                          }))
                        }
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                    </label>

                    <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                      <label className="flex items-start justify-between gap-3 cursor-pointer">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-slate-900">All Paid Short Notes</p>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                              SEPARATE ENROLLMENT
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Grants access to paid Notes playlists only (does not grant Custom Practice Premium status).
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={entitlementForm.paidNotes}
                          onChange={(e) =>
                            setEntitlementForm((prev) => ({
                              ...prev,
                              paidNotes: e.target.checked,
                            }))
                          }
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600"
                        />
                      </label>

                      {!entitlementForm.paidNotes && entitlementCatalog.paidNotes.length > 0 && (
                        <div className="border-t border-slate-100 pt-2 space-y-1.5">
                          <p className="text-[11px] font-semibold text-slate-500">
                            Or select specific Paid Notes Playlists:
                          </p>
                          <div className="max-h-28 overflow-y-auto space-y-1">
                            {entitlementCatalog.paidNotes.map((pl) => {
                              const checked = entitlementForm.paidNotePlaylistIds.includes(pl._id);
                              return (
                                <label
                                  key={pl._id}
                                  className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      setEntitlementForm((prev) => ({
                                        ...prev,
                                        paidNotePlaylistIds: e.target.checked
                                          ? [...prev.paidNotePlaylistIds, pl._id]
                                          : prev.paidNotePlaylistIds.filter((id) => id !== pl._id),
                                      }));
                                    }}
                                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                                  />
                                  <span className="truncate">{pl.title}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                      <label className="flex items-start justify-between gap-3 cursor-pointer">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-slate-900">All Paid Test Series</p>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                              SEPARATE ENROLLMENT
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Grants access to paid Test Series only (does not grant Custom Practice Premium status).
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={entitlementForm.paidTestSeries}
                          onChange={(e) =>
                            setEntitlementForm((prev) => ({
                              ...prev,
                              paidTestSeries: e.target.checked,
                            }))
                          }
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600"
                        />
                      </label>

                      {!entitlementForm.paidTestSeries && entitlementCatalog.paidSeries.length > 0 && (
                        <div className="border-t border-slate-100 pt-2 space-y-1.5">
                          <p className="text-[11px] font-semibold text-slate-500">
                            Or select specific Paid Test Series:
                          </p>
                          <div className="max-h-28 overflow-y-auto space-y-1">
                            {entitlementCatalog.paidSeries.map((sr) => {
                              const checked = entitlementForm.paidTestSeriesIds.includes(sr._id);
                              return (
                                <label
                                  key={sr._id}
                                  className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      setEntitlementForm((prev) => ({
                                        ...prev,
                                        paidTestSeriesIds: e.target.checked
                                          ? [...prev.paidTestSeriesIds, sr._id]
                                          : prev.paidTestSeriesIds.filter((id) => id !== sr._id),
                                      }));
                                    }}
                                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                                  />
                                  <span className="truncate">{sr.title}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Expiry Date & Admin Note */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Expiry Date (Optional)
                      </label>
                      <input
                        type="date"
                        value={entitlementForm.expiresAt}
                        onChange={(e) =>
                          setEntitlementForm((prev) => ({ ...prev, expiresAt: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Reason / Audit Note (Logged)
                      </label>
                      <input
                        type="text"
                        value={entitlementForm.notes}
                        onChange={(e) =>
                          setEntitlementForm((prev) => ({ ...prev, notes: e.target.value }))
                        }
                        placeholder="e.g. Offline batch scholarship"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={entitlementSaving || entitlementLoading}
                  onClick={handleRevokeEntitlements}
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                >
                  Revoke Admin Access
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEntitlementModalOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={entitlementSaving || entitlementLoading}
                    className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
                  >
                    {entitlementSaving ? 'Saving...' : 'Grant / Save Access'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
