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
  Copy,
  Check,
  Upload,
  CreditCard,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { STUDENT_NAV_ITEMS } from '../constants/studentNav';
import { useAuth } from '../context/AuthContext';
import { apiRequest, getStoredToken, API_BASE_URL } from '../services/api';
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
  const { user } = useAuth();
  const [seriesList, setSeriesList] = useState([]);
  const [selectedSeriesId, setSelectedSeriesId] = useState(null);
  const [category, setCategory] = useState('all');
  const [examFilter, setExamFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null); // { type: 'success' | 'error', message: string }
  const [enrollingId, setEnrollingId] = useState(null);
  const [paidModalSeries, setPaidModalSeries] = useState(null);
  const [paymentConfig, setPaymentConfig] = useState({
    upiId: '',
    upiName: 'Spectrum Career Institute, Giridih',
    upiQrUrl: '',
    razorpayEnabled: false,
    razorpayKeyId: '',
  });
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [utrInput, setUtrInput] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submittingProof, setSubmittingProof] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [razorpayLoading, setRazorpayLoading] = useState(false);

  const openCheckoutModal = (series) => {
    setPaidModalSeries(series);
    setUtrInput('');
    setProofUrl('');
    setCheckoutError('');
    setCopiedUpi(false);
  };

  const handleCopyUpi = () => {
    if (!paymentConfig.upiId) return;
    navigator.clipboard?.writeText(paymentConfig.upiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  const handleUploadProof = async (file) => {
    if (!file) return;
    setUploadingProof(true);
    setCheckoutError('');
    try {
      const token = getStoredToken();
      const formData = new FormData();
      formData.append('image', file);
      const res = await fetch(`${API_BASE_URL}/payments/upload-proof`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Screenshot upload failed');
      setProofUrl(data.proofUrl || '');
    } catch (err) {
      setCheckoutError(err.message || 'Failed to upload screenshot');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmitManualProof = async (e) => {
    e.preventDefault();
    if (!paidModalSeries || submittingProof) return;
    if (!utrInput.trim()) {
      setCheckoutError('Please enter your UTR / Transaction ID.');
      return;
    }
    if (!proofUrl) {
      setCheckoutError('Please upload your payment screenshot.');
      return;
    }
    setSubmittingProof(true);
    setCheckoutError('');
    try {
      const data = await apiRequest('/payments/manual', {
        method: 'POST',
        body: JSON.stringify({
          seriesId: paidModalSeries._id,
          utrOrTxnId: utrInput.trim(),
          proofUrl,
        }),
      });
      setSeriesList((prev) =>
        prev.map((s) =>
          s._id === paidModalSeries._id
            ? {
                ...s,
                hasPendingPayment: true,
                latestPaymentOrder: data.order,
              }
            : s
        )
      );
      setPaidModalSeries(null);
    } catch (err) {
      setCheckoutError(err.message || 'Failed to submit payment proof');
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleRazorpayPay = async (targetSeries = paidModalSeries) => {
    if (!targetSeries || razorpayLoading) return;
    setRazorpayLoading(true);
    setCheckoutError('');
    setToast(null);
    try {
      const orderData = await apiRequest('/payments/razorpay/create-order', {
        method: 'POST',
        body: JSON.stringify({ seriesId: targetSeries._id }),
      });

      if (!window.Razorpay) {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          script.onload = resolve;
          script.onerror = () => reject(new Error('Failed to load Razorpay SDK'));
          document.body.appendChild(script);
        });
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'Spectrum Career Institute',
        description: targetSeries.title,
        order_id: orderData.orderId,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
        },
        theme: { color: '#2563eb' },
        modal: {
          ondismiss: () => {
            setRazorpayLoading(false);
            apiRequest('/payments/razorpay/cancel', {
              method: 'POST',
              body: JSON.stringify({
                orderId: orderData.orderId,
                status: 'CANCELLED',
                reason: 'Checkout closed by student',
              }),
            }).catch(() => {});
            setToast({ type: 'error', message: 'Payment cancelled. You can retry anytime.' });
          },
        },
        handler: async (response) => {
          try {
            await apiRequest('/payments/razorpay/verify', {
              method: 'POST',
              body: JSON.stringify({
                ...response,
                seriesId: targetSeries._id,
              }),
            });
            const refreshed = await apiRequest('/student/test-series');
            if (refreshed?.series) {
              setSeriesList(refreshed.series);
            }
            setPaidModalSeries(null);
            setToast({
              type: 'success',
              message: `Payment successful! "${targetSeries.title}" is now unlocked.`,
            });
          } catch (err) {
            // If verify timed out (e.g. WebView network blip), poll backend entitlement once
            const refreshed = await apiRequest('/student/test-series').catch(() => null);
            const unlocked = refreshed?.series?.find(
              (s) => s._id === targetSeries._id && s.isEnrolled
            );
            if (unlocked) {
              setSeriesList(refreshed.series);
              setPaidModalSeries(null);
              setToast({
                type: 'success',
                message: `Payment confirmed! "${targetSeries.title}" is now unlocked.`,
              });
              return;
            }
            const msg = err.message || 'Payment verification failed';
            setCheckoutError(msg);
            setToast({ type: 'error', message: msg });
          }
        },
      });
      rzp.on('payment.failed', (resp) => {
        setRazorpayLoading(false);
        const msg = resp?.error?.description || 'Payment failed. Please try again.';
        apiRequest('/payments/razorpay/cancel', {
          method: 'POST',
          body: JSON.stringify({
            orderId: orderData.orderId,
            status: 'FAILED',
            reason: msg,
          }),
        }).catch(() => {});
        setCheckoutError(msg);
        setToast({ type: 'error', message: msg });
      });
      rzp.open();
    } catch (err) {
      const msg = err.message || 'Unable to start Razorpay checkout';
      setCheckoutError(msg);
      setToast({ type: 'error', message: msg });
    } finally {
      setRazorpayLoading(false);
    }
  };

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
    Promise.all([
      apiRequest('/student/test-series'),
      apiRequest('/payments/config').catch(() => null),
    ])
      .then(([seriesData, cfgData]) => {
        if (!active) return;
        setSeriesList(seriesData.series || []);
        if (cfgData) setPaymentConfig(cfgData);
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

      {toast && (
        <div
          className={`mb-4 flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-3 rounded p-1 hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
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
              const isPending = Boolean(series.hasPendingPayment);
              const handleCardAction = () => {
                if (isEnrolled) {
                  setSelectedSeriesId(series._id);
                } else if (isPaid && !isPending) {
                  if (paymentConfig.razorpayEnabled) {
                    handleRazorpayPay(series);
                  } else {
                    openCheckoutModal(series);
                  }
                } else if (!isPaid) {
                  handleEnrollFree(series);
                }
              };

              return (
              <div
                key={series._id}
                onClick={() => {
                  if (isEnrolled) setSelectedSeriesId(series._id);
                  else if (isPaid && !isPending) handleCardAction();
                }}
                className={`group flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all hover:border-blue-300 hover:shadow-md ${
                  isEnrolled || (isPaid && !isPending) ? 'cursor-pointer' : ''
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
                    {isEnrolled ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/95 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
                        <CheckCircle2 className="h-3 w-3" />
                        Enrolled
                      </span>
                    ) : isPending ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
                        <Clock className="h-3 w-3" />
                        Verification Pending
                      </span>
                    ) : null}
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
                  ) : isPending ? (
                    <button
                      type="button"
                      disabled
                      className="flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-lg bg-amber-100 py-2.5 text-xs font-bold text-amber-800"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      Verification Pending
                    </button>
                  ) : isPaid ? (
                    <div className="space-y-1.5">
                      {series.latestPaymentOrder?.status === 'REJECTED' && (
                        <p className="text-center text-[11px] font-medium text-red-600">
                          Previous proof rejected: {series.latestPaymentOrder.rejectionReason}
                        </p>
                      )}
                      <button
                        type="button"
                        disabled={razorpayLoading}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCardAction();
                        }}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-600 py-2.5 text-xs font-bold text-white transition hover:from-blue-700 hover:to-cyan-700 disabled:opacity-60"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        {series.checkoutState === 'failed' || series.checkoutState === 'cancelled'
                          ? `Retry Payment — ₹${series.price || 0}`
                          : `Buy / Enroll Now — ₹${series.price || 0}`}
                      </button>
                    </div>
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

      {/* Paid Test Series Checkout Modal */}
      {paidModalSeries && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Enroll in Paid Test Series
                </h2>
                <p className="text-xs text-slate-500">{paidModalSeries.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setPaidModalSeries(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {checkoutError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {checkoutError}
              </div>
            )}

            <div className="mb-4 flex items-center justify-between rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3">
              <span className="text-xs font-semibold text-slate-700">Total Payable</span>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-extrabold text-blue-700">
                  ₹{paidModalSeries.price || 0}
                </span>
                {paidModalSeries.originalPrice > (paidModalSeries.price || 0) && (
                  <span className="text-xs text-slate-400 line-through">
                    ₹{paidModalSeries.originalPrice}
                  </span>
                )}
              </div>
            </div>

            {/* Optional Razorpay Online Payment */}
            {paymentConfig.razorpayEnabled && (
              <div className="mb-5">
                <button
                  type="button"
                  disabled={razorpayLoading}
                  onClick={() => handleRazorpayPay(paidModalSeries)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  <CreditCard className="h-4 w-4 text-cyan-300" />
                  {razorpayLoading
                    ? 'Starting Razorpay...'
                    : `Pay Online (Razorpay) — ₹${paidModalSeries.price || 0}`}
                </button>
                <div className="my-3 flex items-center gap-2 text-[11px] font-semibold uppercase text-slate-400">
                  <div className="h-px flex-1 bg-slate-200" />
                  OR Pay via UPI QR
                  <div className="h-px flex-1 bg-slate-200" />
                </div>
              </div>
            )}

            {/* UPI QR + UPI ID Box */}
            <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-center">
              {paymentConfig.upiQrUrl ? (
                <img
                  src={paymentConfig.upiQrUrl}
                  alt="UPI QR Code"
                  className="mx-auto mb-3 h-44 w-44 rounded-xl border border-slate-200 bg-white object-contain p-1.5"
                />
              ) : paymentConfig.upiId ? (
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                    `upi://pay?pa=${paymentConfig.upiId}&pn=${paymentConfig.upiName}&am=${
                      paidModalSeries.price || 0
                    }&cu=INR`
                  )}`}
                  alt="UPI QR Code"
                  className="mx-auto mb-3 h-44 w-44 rounded-xl border border-slate-200 bg-white p-2"
                />
              ) : (
                <p className="mb-2 text-xs text-slate-500">
                  Pay at <strong>{paymentConfig.upiName}</strong> or ask Admin for UPI details.
                </p>
              )}

              {paymentConfig.upiId && (
                <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs">
                  <span className="font-mono font-semibold text-slate-800">
                    {paymentConfig.upiId}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-100"
                  >
                    {copiedUpi ? (
                      <>
                        <Check className="h-3 w-3" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Manual Payment Proof Form */}
            <form onSubmit={handleSubmitManualProof} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  UTR / Transaction ID
                </label>
                <input
                  type="text"
                  required
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                  placeholder="e.g., 436128945102"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Upload Payment Screenshot
                </label>
                {proofUrl ? (
                  <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
                    <img
                      src={proofUrl}
                      alt="Payment screenshot preview"
                      className="mx-auto max-h-44 rounded-lg object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => setProofUrl('')}
                      className="mt-2 w-full rounded-lg border border-red-200 bg-red-50 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      Remove Screenshot
                    </button>
                  </div>
                ) : (
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-center transition hover:border-blue-400 hover:bg-blue-50/40">
                    <Upload className="mb-1 h-5 w-5 text-blue-600" />
                    <span className="text-xs font-semibold text-slate-700">
                      {uploadingProof
                        ? 'Uploading screenshot...'
                        : 'Click to upload UPI payment screenshot'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingProof}
                      onChange={(e) => handleUploadProof(e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setPaidModalSeries(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingProof || uploadingProof}
                  className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-5 py-2 text-xs font-bold text-white hover:from-blue-700 hover:to-cyan-700 disabled:opacity-60"
                >
                  {submittingProof ? 'Submitting...' : 'Submit Payment Proof'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
