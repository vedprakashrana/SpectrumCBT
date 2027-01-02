import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Eye,
  CheckCircle2,
  Archive,
  Download,
  Trophy,
  FileSpreadsheet,
  X,
  Trash2,
  Layers,
  Plus,
  ArrowUp,
  ArrowDown,
  Pencil,
  Sparkles,
  ListChecks,
  Image as ImageIcon,
  Users,
  Upload,
  IndianRupee,
  Check,
  Ban,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { ADMIN_NAV_ITEMS } from '../constants/adminNav';
import { apiRequest, getStoredToken, API_BASE_URL } from '../services/api';
import { getExamBadgeClass, getExamLabel } from '../utils/examBadge';

const SERIES_TYPE_LABELS = {
  FULL_LENGTH: 'Full Length',
  PYQ: 'PYQ',
  CUSTOM: 'Custom',
};

export default function AdminTests() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [viewMode, setViewMode] = useState('playlists'); // 'playlists' | 'all_tests'

  const [tests, setTests] = useState([]);
  const [seriesList, setSeriesList] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [resultsModal, setResultsModal] = useState(null);
  const [loadingResults, setLoadingResults] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Playlist modals
  const [playlistModal, setPlaylistModal] = useState(null); // null | { mode: 'create' | 'edit', series? }
  const [playlistForm, setPlaylistForm] = useState({
    title: '',
    exam: 'JEE_MAIN',
    seriesType: 'FULL_LENGTH',
    description: '',
    isPublished: true,
    accessType: 'FREE',
    price: '',
    originalPrice: '',
    thumbnailUrl: '',
  });
  const [savingPlaylist, setSavingPlaylist] = useState(false);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [playlistModalError, setPlaylistModalError] = useState('');

  const [accessSeries, setAccessSeries] = useState(null);
  const [grantEmail, setGrantEmail] = useState('');
  const [grantingAccess, setGrantingAccess] = useState(false);
  const [accessError, setAccessError] = useState('');

  // Payments & Enrollments tab state
  const [paymentOrders, setPaymentOrders] = useState([]);
  const [pendingPaymentsCount, setPendingPaymentsCount] = useState(0);
  const [paymentFilter, setPaymentFilter] = useState('PENDING');
  const [upiConfig, setUpiConfig] = useState({
    upiId: '',
    upiName: 'Spectrum Career Institute, Giridih',
    upiQrUrl: '',
  });
  const [savingUpiConfig, setSavingUpiConfig] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [proofLightboxUrl, setProofLightboxUrl] = useState('');
  const [processingOrderId, setProcessingOrderId] = useState(null);

  const [practiceConfig, setPracticeConfig] = useState({
    priceInr: 99,
    compareAtPriceInr: '',
    offerLabel: '',
    offerEndsAt: '',
    dailyTestLimit: 10,
    isEnabled: true,
    reason: '',
    updatedAt: null,
  });
  const [practiceAuditLogs, setPracticeAuditLogs] = useState([]);
  const [savingPracticeConfig, setSavingPracticeConfig] = useState(false);

  const [manageTestsSeries, setManageTestsSeries] = useState(null); // series object
  const [selectedTestIds, setSelectedTestIds] = useState([]);
  const [testSearch, setTestSearch] = useState('');
  const [savingTests, setSavingTests] = useState(false);
  const [autoGrouping, setAutoGrouping] = useState(false);

  const loadPayments = async (filterStatus = paymentFilter) => {
    try {
      const qs = filterStatus ? `?status=${filterStatus}` : '';
      const [data, practiceCfgData] = await Promise.all([
        apiRequest(`/admin/payments${qs}`),
        apiRequest('/admin/practice/config').catch(() => null),
      ]);
      setPaymentOrders(data.orders || []);
      setPendingPaymentsCount(data.pendingCount || 0);
      if (data.config) setUpiConfig(data.config);
      if (practiceCfgData?.config) {
        const c = practiceCfgData.config;
        setPracticeConfig({
          priceInr: c.priceInr ?? 99,
          compareAtPriceInr: c.compareAtPriceInr ?? '',
          offerLabel: c.offerLabel || '',
          offerEndsAt: c.offerEndsAt ? new Date(c.offerEndsAt).toISOString().slice(0, 10) : '',
          dailyTestLimit: c.dailyTestLimit ?? 10,
          isEnabled: c.isEnabled !== false,
          reason: '',
          updatedAt: c.updatedAt || null,
        });
      }
      if (Array.isArray(practiceCfgData?.auditLogs)) {
        setPracticeAuditLogs(practiceCfgData.auditLogs);
      }
    } catch (err) {
      setError(err.message || 'Failed to load payment orders');
    }
  };

  const handleSavePracticeConfig = async (e) => {
    e.preventDefault();
    setSavingPracticeConfig(true);
    setError('');
    try {
      const data = await apiRequest('/admin/practice/config', {
        method: 'PUT',
        body: JSON.stringify({
          priceInr: Number(practiceConfig.priceInr) || 99,
          compareAtPriceInr:
            practiceConfig.compareAtPriceInr === '' || practiceConfig.compareAtPriceInr === null
              ? null
              : Number(practiceConfig.compareAtPriceInr),
          offerLabel: practiceConfig.offerLabel || '',
          offerEndsAt: practiceConfig.offerEndsAt || null,
          dailyTestLimit: Number(practiceConfig.dailyTestLimit) || 10,
          isEnabled: Boolean(practiceConfig.isEnabled),
          reason: practiceConfig.reason || '',
        }),
      });
      if (data.config) {
        const c = data.config;
        setPracticeConfig({
          priceInr: c.priceInr ?? 99,
          compareAtPriceInr: c.compareAtPriceInr ?? '',
          offerLabel: c.offerLabel || '',
          offerEndsAt: c.offerEndsAt ? new Date(c.offerEndsAt).toISOString().slice(0, 10) : '',
          dailyTestLimit: c.dailyTestLimit ?? 10,
          isEnabled: c.isEnabled !== false,
          reason: '',
          updatedAt: c.updatedAt || null,
        });
      }
      if (Array.isArray(data.auditLogs)) {
        setPracticeAuditLogs(data.auditLogs);
      }
      setNotice('Saved Premium Pricing & Offer settings.');
    } catch (err) {
      setError(err.message || 'Failed to save practice settings');
    } finally {
      setSavingPracticeConfig(false);
    }
  };

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const [testsData, seriesData, paymentsData] = await Promise.all([
        apiRequest(`/admin/tests${qs}`),
        apiRequest('/admin/test-series'),
        apiRequest(`/admin/payments${paymentFilter ? `?status=${paymentFilter}` : ''}`).catch(
          () => null
        ),
      ]);
      setTests(testsData.tests || []);
      setSeriesList(seriesData.series || []);
      if (paymentsData) {
        setPaymentOrders(paymentsData.orders || []);
        setPendingPaymentsCount(paymentsData.pendingCount || 0);
        if (paymentsData.config) setUpiConfig(paymentsData.config);
      }
    } catch (err) {
      setError(err.message || 'Failed to load tests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  useEffect(() => {
    if (viewMode === 'payments') {
      loadPayments(paymentFilter);
    }
  }, [paymentFilter, viewMode]);

  useEffect(() => {
    const resultsId = searchParams.get('results');
    if (resultsId && tests.length > 0) {
      const target = tests.find((t) => String(t._id) === String(resultsId));
      if (target) {
        openResults(target);
        setSearchParams({}, { replace: true });
      }
    }
  }, [searchParams, tests]);

  const unassignedCount = useMemo(() => {
    const assigned = new Set();
    for (const s of seriesList) {
      for (const t of s.testIds || []) {
        assigned.add(String(t._id || t));
      }
    }
    return tests.filter((t) => t.status !== 'archived' && !assigned.has(String(t._id))).length;
  }, [tests, seriesList]);

  const handlePermanentDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setError('');
    try {
      await apiRequest(`/admin/tests/${deleteTarget._id}`, { method: 'DELETE' });
      setTests((prev) => prev.filter((t) => t._id !== deleteTarget._id));
      setSeriesList((prev) =>
        prev.map((s) => ({
          ...s,
          testIds: (s.testIds || []).filter((t) => String(t._id || t) !== String(deleteTarget._id)),
        }))
      );
      setDeleteTarget(null);
    } catch (err) {
      setError(err.message || 'Failed to delete test');
    } finally {
      setDeleting(false);
    }
  };

  const updateStatus = async (testId, status) => {
    setError('');
    try {
      await apiRequest(`/admin/tests/${testId}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to update status');
    }
  };

  const openResults = async (test) => {
    setLoadingResults(true);
    setResultsModal({ test, results: [] });
    try {
      const data = await apiRequest(`/admin/tests/${test._id}/results`);
      setResultsModal({ test: data.test, results: data.results || [] });
    } catch (err) {
      setError(err.message || 'Failed to load leaderboard');
      setResultsModal(null);
    } finally {
      setLoadingResults(false);
    }
  };

  const handleExportCsv = async (testId) => {
    try {
      const token = getStoredToken();
      const response = await fetch(`${API_BASE_URL}/admin/tests/${testId}/results?format=csv`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error('CSV export failed');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `test-${testId}-results.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Failed to export CSV');
    }
  };

  const openCreatePlaylist = () => {
    setPlaylistModalError('');
    setPlaylistForm({
      title: '',
      exam: 'JEE_MAIN',
      seriesType: 'FULL_LENGTH',
      description: '',
      isPublished: true,
      accessType: 'FREE',
      price: '',
      originalPrice: '',
      thumbnailUrl: '',
    });
    setPlaylistModal({ mode: 'create' });
  };

  const openEditPlaylist = (series) => {
    setPlaylistModalError('');
    setPlaylistForm({
      title: series.title,
      exam: series.exam,
      seriesType: series.seriesType || 'FULL_LENGTH',
      description: series.description || '',
      isPublished: series.isPublished !== false,
      accessType: series.accessType || 'FREE',
      price: series.price ? String(series.price) : '',
      originalPrice: series.originalPrice ? String(series.originalPrice) : '',
      thumbnailUrl: series.thumbnailUrl || '',
    });
    setPlaylistModal({ mode: 'edit', series });
  };

  const handleThumbnailUpload = async (file) => {
    if (!file) return;
    setUploadingThumb(true);
    setPlaylistModalError('');
    setError('');
    try {
      const token = getStoredToken();
      const formData = new FormData();
      formData.append('image', file);
      const res = await fetch(`${API_BASE_URL}/admin/upload-image?folder=thumbnails`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || `Upload failed (${res.status})`);
      const uploadedUrl = data.url || data.imageUrl || '';
      if (!uploadedUrl) throw new Error('Server did not return an image URL');
      setPlaylistForm((prev) => ({ ...prev, thumbnailUrl: uploadedUrl }));
    } catch (err) {
      const msg = err.message || 'Failed to upload thumbnail';
      setPlaylistModalError(msg);
      setError(msg);
    } finally {
      setUploadingThumb(false);
    }
  };

  const handleGrantAccess = async (e) => {
    e.preventDefault();
    if (!accessSeries || !grantEmail.trim() || grantingAccess) return;
    setGrantingAccess(true);
    setAccessError('');
    try {
      const trimmed = grantEmail.trim();
      const payload = trimmed.includes('@') ? { email: trimmed } : { userId: trimmed };
      const data = await apiRequest(`/admin/test-series/${accessSeries._id}/enroll`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSeriesList((prev) =>
        prev.map((s) => (s._id === data.series._id ? data.series : s))
      );
      setAccessSeries(data.series);
      setGrantEmail('');
    } catch (err) {
      setAccessError(err.message || 'Failed to grant access');
    } finally {
      setGrantingAccess(false);
    }
  };

  const handleRevokeAccess = async (userId) => {
    if (!accessSeries) return;
    setAccessError('');
    try {
      const data = await apiRequest(
        `/admin/test-series/${accessSeries._id}/enroll/${userId}`,
        { method: 'DELETE' }
      );
      setSeriesList((prev) =>
        prev.map((s) => (s._id === data.series._id ? data.series : s))
      );
      setAccessSeries(data.series);
    } catch (err) {
      setAccessError(err.message || 'Failed to revoke access');
    }
  };

  const handleSavePlaylist = async (e) => {
    e.preventDefault();
    if (!playlistForm.title.trim() || savingPlaylist) return;
    setSavingPlaylist(true);
    setError('');
    try {
      if (playlistModal.mode === 'create') {
        const data = await apiRequest('/admin/test-series', {
          method: 'POST',
          body: JSON.stringify(playlistForm),
        });
        if (data.removedFromOppositeCount > 0) {
          const targetLabel = playlistForm.accessType === 'PAID' ? 'Free' : 'Paid';
          setNotice(
            `Removed ${data.removedFromOppositeCount} test(s) from ${targetLabel} playlists (${(
              data.removedFromSeriesTitles || []
            ).join(', ')}) to keep Paid & Free separate.`
          );
          await loadData();
        } else {
          setSeriesList((prev) => [...prev, data.series]);
        }
      } else {
        const data = await apiRequest(`/admin/test-series/${playlistModal.series._id}`, {
          method: 'PUT',
          body: JSON.stringify(playlistForm),
        });
        if (data.removedFromOppositeCount > 0) {
          const targetLabel = playlistForm.accessType === 'PAID' ? 'Free' : 'Paid';
          setNotice(
            `Removed ${data.removedFromOppositeCount} test(s) from ${targetLabel} playlists (${(
              data.removedFromSeriesTitles || []
            ).join(', ')}) to keep Paid & Free separate.`
          );
          await loadData();
        } else {
          setSeriesList((prev) =>
            prev.map((s) => (s._id === data.series._id ? data.series : s))
          );
        }
      }
      setPlaylistModal(null);
    } catch (err) {
      setError(err.message || 'Failed to save playlist');
    } finally {
      setSavingPlaylist(false);
    }
  };

  const handleTogglePlaylistPublish = async (series) => {
    setError('');
    try {
      const data = await apiRequest(`/admin/test-series/${series._id}`, {
        method: 'PUT',
        body: JSON.stringify({ isPublished: !series.isPublished }),
      });
      setSeriesList((prev) =>
        prev.map((s) => (s._id === data.series._id ? data.series : s))
      );
    } catch (err) {
      setError(err.message || 'Failed to toggle playlist visibility');
    }
  };

  const handleDeletePlaylist = async (series) => {
    if (!window.confirm(`Delete playlist "${series.title}"? (Underlying tests will not be deleted.)`)) {
      return;
    }
    setError('');
    try {
      await apiRequest(`/admin/test-series/${series._id}`, { method: 'DELETE' });
      setSeriesList((prev) => prev.filter((s) => s._id !== series._id));
    } catch (err) {
      setError(err.message || 'Failed to delete playlist');
    }
  };

  const handleMoveTestInPlaylist = async (series, idx, direction) => {
    const targetIdx = idx + direction;
    const current = [...(series.testIds || [])];
    if (targetIdx < 0 || targetIdx >= current.length) return;
    const [moved] = current.splice(idx, 1);
    current.splice(targetIdx, 0, moved);
    const newIds = current.map((t) => t._id || t);

    try {
      const data = await apiRequest(`/admin/test-series/${series._id}`, {
        method: 'PUT',
        body: JSON.stringify({ testIds: newIds }),
      });
      setSeriesList((prev) =>
        prev.map((s) => (s._id === data.series._id ? data.series : s))
      );
    } catch (err) {
      setError(err.message || 'Failed to reorder tests');
    }
  };

  const handleRemoveTestFromPlaylist = async (series, testId) => {
    const newIds = (series.testIds || [])
      .map((t) => String(t._id || t))
      .filter((id) => id !== String(testId));

    try {
      const data = await apiRequest(`/admin/test-series/${series._id}`, {
        method: 'PUT',
        body: JSON.stringify({ testIds: newIds }),
      });
      setSeriesList((prev) =>
        prev.map((s) => (s._id === data.series._id ? data.series : s))
      );
    } catch (err) {
      setError(err.message || 'Failed to remove test from playlist');
    }
  };

  const openManageTests = (series) => {
    setManageTestsSeries(series);
    setSelectedTestIds((series.testIds || []).map((t) => String(t._id || t)));
    setTestSearch('');
  };

  const handleSaveManagedTests = async () => {
    if (!manageTestsSeries || savingTests) return;
    setSavingTests(true);
    setError('');
    try {
      const data = await apiRequest(`/admin/test-series/${manageTestsSeries._id}`, {
        method: 'PUT',
        body: JSON.stringify({ testIds: selectedTestIds }),
      });
      if (data.removedFromOppositeCount > 0) {
        const isPaidTarget =
          manageTestsSeries.accessType === 'PAID' || Number(manageTestsSeries.price || 0) > 0;
        const removedFromLabel = isPaidTarget ? 'Free' : 'Paid';
        setNotice(
          `Removed ${data.removedFromOppositeCount} test(s) from ${removedFromLabel} playlists (${(
            data.removedFromSeriesTitles || []
          ).join(', ')}) to keep Paid & Free separate.`
        );
        await loadData();
      } else {
        setSeriesList((prev) =>
          prev.map((s) => (s._id === data.series._id ? data.series : s))
        );
      }
      setManageTestsSeries(null);
    } catch (err) {
      setError(err.message || 'Failed to update playlist tests');
    } finally {
      setSavingTests(false);
    }
  };

  const handleAutoGroup = async () => {
    setAutoGrouping(true);
    setError('');
    try {
      const data = await apiRequest('/admin/test-series/auto-group', { method: 'POST' });
      setSeriesList(data.series || []);
    } catch (err) {
      setError(err.message || 'Failed to auto-group tests');
    } finally {
      setAutoGrouping(false);
    }
  };

  const handleQrUpload = async (file) => {
    if (!file) return;
    setUploadingQr(true);
    setError('');
    try {
      const token = getStoredToken();
      const formData = new FormData();
      formData.append('image', file);
      const res = await fetch(`${API_BASE_URL}/admin/upload-image?folder=thumbnails`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'QR upload failed');
      setUpiConfig((prev) => ({ ...prev, upiQrUrl: data.url || data.imageUrl || '' }));
    } catch (err) {
      setError(err.message || 'Failed to upload QR image');
    } finally {
      setUploadingQr(false);
    }
  };

  const handleSaveUpiConfig = async (e) => {
    e.preventDefault();
    setSavingUpiConfig(true);
    setError('');
    try {
      await apiRequest('/admin/payments/config', {
        method: 'PUT',
        body: JSON.stringify(upiConfig),
      });
    } catch (err) {
      setError(err.message || 'Failed to save UPI settings');
    } finally {
      setSavingUpiConfig(false);
    }
  };

  const handleApproveOrder = async (orderId) => {
    setProcessingOrderId(orderId);
    setError('');
    try {
      await apiRequest(`/admin/payments/${orderId}/approve`, { method: 'POST' });
      await Promise.all([loadPayments(paymentFilter), loadData()]);
    } catch (err) {
      setError(err.message || 'Failed to approve payment');
    } finally {
      setProcessingOrderId(null);
    }
  };

  const handleRejectOrder = async (orderId) => {
    const reason = window.prompt('Optional rejection reason (shown to student):', 'Invalid UTR or screenshot');
    if (reason === null) return;
    setProcessingOrderId(orderId);
    setError('');
    try {
      await apiRequest(`/admin/payments/${orderId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      await loadPayments(paymentFilter);
    } catch (err) {
      setError(err.message || 'Failed to reject payment');
    } finally {
      setProcessingOrderId(null);
    }
  };

  return (
    <DashboardLayout
      title="Test Manager"
      subtitle="Curate Test Series Playlists, review drafts, publish exams, and export leaderboards"
      navItems={ADMIN_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {notice && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="ml-3 rounded p-1 hover:bg-amber-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Top View Mode + Actions */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setViewMode('playlists')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
              viewMode === 'playlists'
                ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Test Series Playlists ({seriesList.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('all_tests')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
              viewMode === 'all_tests'
                ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ListChecks className="h-3.5 w-3.5" />
            All Tests ({tests.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('payments')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
              viewMode === 'payments'
                ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <IndianRupee className="h-3.5 w-3.5" />
            Payments & Enrollments
            {pendingPaymentsCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  viewMode === 'payments'
                    ? 'bg-white text-blue-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {pendingPaymentsCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'playlists' && unassignedCount > 0 && (
            <button
              type="button"
              disabled={autoGrouping}
              onClick={handleAutoGroup}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50 px-3.5 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {autoGrouping ? 'Grouping...' : `Auto-Group Unassigned (${unassignedCount})`}
            </button>
          )}
          {viewMode === 'playlists' && (
            <button
              type="button"
              onClick={openCreatePlaylist}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:from-blue-700 hover:to-cyan-700"
            >
              <Plus className="h-4 w-4" />
              Create Playlist
            </button>
          )}
          <Link
            to="/admin/json-importer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-blue-600" />
            Import Test via JSON
          </Link>
        </div>
      </div>

      {viewMode === 'playlists' ? (
        loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Loading playlists...
          </div>
        ) : seriesList.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="mb-3 text-sm text-slate-500">No playlists created yet.</p>
            <button
              type="button"
              onClick={openCreatePlaylist}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Create First Playlist
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {seriesList.map((series) => {
              const items = series.testIds || [];
              return (
                <div
                  key={series._id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div>
                    {series.thumbnailUrl && (
                      <div className="mb-3 overflow-hidden rounded-xl border border-slate-200 aspect-video bg-slate-100">
                        <img
                          src={series.thumbnailUrl}
                          alt={series.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                    <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getExamBadgeClass(
                            series.exam
                          )}`}
                        >
                          {getExamLabel(series.exam)}
                        </span>
                        <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          {SERIES_TYPE_LABELS[series.seriesType] || series.seriesType}
                        </span>
                        {series.accessType === 'PAID' ? (
                          <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                            ₹{series.price || 0}
                            {series.originalPrice > (series.price || 0) && (
                              <span className="ml-1 line-through text-slate-400">
                                ₹{series.originalPrice}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                            FREE
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setAccessSeries(series);
                            setAccessError('');
                            setGrantEmail('');
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          title="Manage Student Enrollment"
                        >
                          <Users className="h-3 w-3 text-blue-600" />
                          {(series.enrolledUsers || []).length}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTogglePlaylistPublish(series)}
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                            series.isPublished
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-100'
                              : 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200 hover:bg-amber-100'
                          }`}
                        >
                          {series.isPublished ? 'Published' : 'Upcoming (Hidden)'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditPlaylist(series)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          title="Edit Playlist"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePlaylist(series)}
                          className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 hover:text-red-700"
                          title="Delete Playlist"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <h3 className="text-base font-bold text-slate-900">{series.title}</h3>
                    {series.description && (
                      <p className="mt-1 text-xs text-slate-500">{series.description}</p>
                    )}

                    <div className="mt-4 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                        <span>Tests in Playlist ({items.length})</span>
                        <button
                          type="button"
                          onClick={() => openManageTests(series)}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <Plus className="h-3 w-3" />
                          Add / Remove Tests
                        </button>
                      </div>

                      {items.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">
                          No tests in this playlist yet. Click "Add / Remove Tests" above.
                        </div>
                      ) : (
                        <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                          {items.map((t, idx) => (
                            <div
                              key={t._id || idx}
                              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-semibold text-slate-800">
                                  {idx + 1}. {t.title || 'Untitled Test'}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {t.status === 'published' ? 'Published' : t.status} •{' '}
                                  {t.questions?.length || 0} Qs • {t.totalMarks || 0} Marks
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveTestInPlaylist(series, idx, -1)}
                                  className="rounded p-1 text-slate-500 hover:bg-white disabled:opacity-30"
                                  title="Move Up"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === items.length - 1}
                                  onClick={() => handleMoveTestInPlaylist(series, idx, 1)}
                                  className="rounded p-1 text-slate-500 hover:bg-white disabled:opacity-30"
                                  title="Move Down"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                <Link
                                  to={`/admin/tests/${t._id}/review`}
                                  className="rounded p-1 text-blue-600 hover:bg-white"
                                  title="Review Test"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveTestFromPlaylist(series, t._id)}
                                  className="rounded p-1 text-red-500 hover:bg-white"
                                  title="Remove from Playlist"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* Existing All Tests Table */
        <>
          <div className="mb-4 inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            {[
              { label: 'All', value: '' },
              { label: 'Drafts', value: 'draft' },
              { label: 'Published', value: 'published' },
              { label: 'Archived', value: 'archived' },
            ].map((tab) => (
              <button
                key={tab.label}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  statusFilter === tab.value
                    ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Test Title</th>
                    <th className="px-5 py-3">Exam / Type</th>
                    <th className="px-5 py-3">Questions</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                        Loading tests...
                      </td>
                    </tr>
                  ) : tests.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                        <p className="mb-3">No tests created yet.</p>
                        <Link
                          to="/admin/json-importer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2 text-xs font-semibold text-white"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                          Import Test via JSON
                        </Link>
                      </td>
                    </tr>
                  ) : (
                    tests.map((t) => (
                      <tr key={t._id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-slate-900">{t.title}</p>
                          <p className="text-xs text-slate-500">
                            {t.durationMinutes} mins • {t.totalMarks} marks
                          </p>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${getExamBadgeClass(
                              t.exam
                            )}`}
                          >
                            {getExamLabel(t.exam)}
                          </span>
                          <p className="mt-1 text-xs text-slate-500">{t.testType}</p>
                        </td>
                        <td className="px-5 py-3.5 text-slate-700">{t.questions?.length || 0}</td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                              t.status === 'published'
                                ? 'bg-emerald-50 text-emerald-700'
                                : t.status === 'draft'
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {t.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <Link
                              to={`/admin/tests/${t._id}/review`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Review
                            </Link>

                            {t.status !== 'published' && (
                              <button
                                type="button"
                                onClick={() => updateStatus(t._id, 'published')}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Publish
                              </button>
                            )}

                            {t.status !== 'archived' && (
                              <button
                                type="button"
                                onClick={() => updateStatus(t._id, 'archived')}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                              >
                                <Archive className="h-3.5 w-3.5" />
                                Archive
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => openResults(t)}
                              className="inline-flex items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100"
                            >
                              <Trophy className="h-3.5 w-3.5" />
                              Results
                            </button>

                            <button
                              type="button"
                              onClick={() => handleExportCsv(t._id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              <Download className="h-3.5 w-3.5" />
                              CSV
                            </button>

                            <button
                              type="button"
                              onClick={() => setDeleteTarget(t)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                              title="Permanently Delete Test"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {viewMode === 'payments' && (
        <div className="space-y-6">
          {/* UPI Payment Settings */}
          <form
            onSubmit={handleSaveUpiConfig}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  UPI Payment Settings (Shown in Student Checkout)
                </h3>
                <p className="text-xs text-slate-500">
                  Configure your official UPI ID and QR image for paid test series.
                </p>
              </div>
              <button
                type="submit"
                disabled={savingUpiConfig || uploadingQr}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {savingUpiConfig ? 'Saving...' : 'Save UPI Settings'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">UPI ID</label>
                <input
                  type="text"
                  value={upiConfig.upiId}
                  onChange={(e) => setUpiConfig({ ...upiConfig, upiId: e.target.value })}
                  placeholder="e.g., spectrum@upi"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Display / Institute Name
                </label>
                <input
                  type="text"
                  value={upiConfig.upiName}
                  onChange={(e) => setUpiConfig({ ...upiConfig, upiName: e.target.value })}
                  placeholder="Spectrum Career Institute, Giridih"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Custom UPI QR Image (Optional)
                </label>
                <div className="flex items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                    <Upload className="h-3.5 w-3.5 text-blue-600" />
                    {uploadingQr ? 'Uploading...' : upiConfig.upiQrUrl ? 'Replace QR' : 'Upload QR'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingQr}
                      onChange={(e) => handleQrUpload(e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                  {upiConfig.upiQrUrl && (
                    <button
                      type="button"
                      onClick={() => setProofLightboxUrl(upiConfig.upiQrUrl)}
                      className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700"
                    >
                      Preview QR
                    </button>
                  )}
                </div>
              </div>
            </div>
          </form>

          {/* Premium Pricing & Offers Card */}
          <form
            onSubmit={handleSavePracticeConfig}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Premium Pricing &amp; Offers (Custom Practice)
                </h3>
                <p className="text-xs text-slate-500">
                  Adjust unlock price, strike-through MRP, festival offer badge, and expiry without redeploying.
                </p>
              </div>
              <button
                type="submit"
                disabled={savingPracticeConfig}
                className="rounded-xl bg-[#0f3460] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {savingPracticeConfig ? 'Saving...' : 'Save Pricing & Offer'}
              </button>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-500">Quick Presets:</span>
              {[
                {
                  label: 'Reset ₹99',
                  patch: { priceInr: 99, compareAtPriceInr: '', offerLabel: '', offerEndsAt: '', reason: 'Reset to standard ₹99' },
                },
                {
                  label: '20% Off (₹79)',
                  patch: { priceInr: 79, compareAtPriceInr: 99, offerLabel: 'Limited Time', reason: '20% discount preset' },
                },
                {
                  label: '50% Off (₹49)',
                  patch: { priceInr: 49, compareAtPriceInr: 99, offerLabel: 'Festival Offer', reason: '50% festival offer preset' },
                },
                {
                  label: '₹149 Standard',
                  patch: { priceInr: 149, compareAtPriceInr: '', offerLabel: '', offerEndsAt: '', reason: 'Updated to ₹149' },
                },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setPracticeConfig((prev) => ({ ...prev, ...preset.patch }))}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Unlock Price (₹ INR)
                </label>
                <input
                  type="number"
                  min="1"
                  max="50000"
                  required
                  value={practiceConfig.priceInr}
                  onChange={(e) =>
                    setPracticeConfig({ ...practiceConfig, priceInr: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  MRP / Strike-through Price (₹ Optional)
                </label>
                <input
                  type="number"
                  min="1"
                  max="100000"
                  placeholder="e.g. 199"
                  value={practiceConfig.compareAtPriceInr}
                  onChange={(e) =>
                    setPracticeConfig({ ...practiceConfig, compareAtPriceInr: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Offer Label (Optional)
                </label>
                <input
                  type="text"
                  maxLength={40}
                  placeholder="e.g. Festival Offer, Holi Sale"
                  value={practiceConfig.offerLabel}
                  onChange={(e) =>
                    setPracticeConfig({ ...practiceConfig, offerLabel: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Offer Expiry Date (Optional)
                </label>
                <input
                  type="date"
                  value={practiceConfig.offerEndsAt}
                  onChange={(e) =>
                    setPracticeConfig({ ...practiceConfig, offerEndsAt: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Daily Test Limit (per student)
                </label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  required
                  value={practiceConfig.dailyTestLimit}
                  onChange={(e) =>
                    setPracticeConfig({ ...practiceConfig, dailyTestLimit: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Change Reason (Audit Log)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Diwali flash sale"
                  value={practiceConfig.reason}
                  onChange={(e) =>
                    setPracticeConfig({ ...practiceConfig, reason: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(practiceConfig.isEnabled)}
                  onChange={(e) =>
                    setPracticeConfig({ ...practiceConfig, isEnabled: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                Enable Custom Practice Builder
              </label>

              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span>Student Preview:</span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
                  Unlock ₹{practiceConfig.priceInr || 99}
                  {Number(practiceConfig.compareAtPriceInr) > Number(practiceConfig.priceInr) && (
                    <span className="line-through text-amber-600/80 font-medium">
                      ₹{practiceConfig.compareAtPriceInr}
                    </span>
                  )}
                  {practiceConfig.offerLabel && (
                    <span className="rounded bg-amber-200/80 px-1.5 py-0.5 text-[10px] text-amber-950">
                      {practiceConfig.offerLabel}
                    </span>
                  )}
                </span>
              </div>
            </div>

            {practiceAuditLogs.length > 0 && (
              <div className="border-t border-slate-100 pt-3">
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Recent Price Audit Log
                </p>
                <div className="max-h-24 overflow-y-auto space-y-1 text-xs text-slate-600">
                  {practiceAuditLogs.slice(0, 4).map((log) => (
                    <div key={log._id} className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        ₹{log.oldPriceInr} → <strong>₹{log.newPriceInr}</strong>
                        {log.offerLabel ? ` (${log.offerLabel})` : ''}
                        {log.reason ? ` — ${log.reason}` : ''}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {log.timestamp ? new Date(log.timestamp).toLocaleString('en-IN') : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </form>

          {/* Payment Requests Filter & Table */}
          <div className="space-y-4">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
              {[
                { label: `Pending (${pendingPaymentsCount})`, value: 'PENDING' },
                { label: 'Approved', value: 'APPROVED' },
                { label: 'Rejected', value: 'REJECTED' },
                { label: 'Paid (Razorpay)', value: 'PAID' },
                { label: 'All', value: '' },
              ].map((tab) => (
                <button
                  key={tab.label}
                  type="button"
                  onClick={() => setPaymentFilter(tab.value)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                    paymentFilter === tab.value
                      ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Student</th>
                      <th className="px-5 py-3">Test Series</th>
                      <th className="px-5 py-3">Amount & UTR</th>
                      <th className="px-5 py-3">Proof</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paymentOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                          No payment requests in this category.
                        </td>
                      </tr>
                    ) : (
                      paymentOrders.map((order) => (
                        <tr key={order._id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-slate-900">
                              {order.userId?.name || 'Student'}
                            </p>
                            <p className="text-xs text-slate-500">{order.userId?.email}</p>
                          </td>
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-slate-800">
                              {order.seriesId?.title || 'Deleted Series'}
                            </p>
                            <p className="text-xs text-slate-500">
                              {new Date(order.createdAt).toLocaleString('en-IN')}
                            </p>
                          </td>
                          <td className="px-5 py-3.5">
                            <p className="font-bold text-slate-900">₹{order.amount}</p>
                            <p className="font-mono text-xs text-slate-600">
                              {order.utrOrTxnId || '—'}
                            </p>
                          </td>
                          <td className="px-5 py-3.5">
                            {order.proofUrl ? (
                              <button
                                type="button"
                                onClick={() => setProofLightboxUrl(order.proofUrl)}
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                              >
                                <ImageIcon className="h-3.5 w-3.5" />
                                View Proof
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">No screenshot</span>
                            )}
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                order.status === 'APPROVED' || order.status === 'PAID'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : order.status === 'REJECTED'
                                    ? 'bg-red-50 text-red-700'
                                    : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {order.status}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            {order.status === 'PENDING' ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={processingOrderId === order._id}
                                  onClick={() => handleApproveOrder(order._id)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={processingOrderId === order._id}
                                  onClick={() => handleRejectOrder(order._id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-60"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">
                                {order.verifiedAt
                                  ? new Date(order.verifiedAt).toLocaleDateString('en-IN')
                                  : 'Processed'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Payment Screenshot Lightbox */}
      {proofLightboxUrl && (
        <div
          onClick={() => setProofLightboxUrl('')}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-2xl overflow-hidden rounded-2xl bg-white p-3 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setProofLightboxUrl('')}
              className="absolute right-3 top-3 rounded-full bg-slate-900/75 p-1.5 text-white hover:bg-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={proofLightboxUrl}
              alt="Payment proof"
              className="max-h-[82vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}

      {/* Create / Edit Playlist Modal */}
      {playlistModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSavePlaylist}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {playlistModal.mode === 'create' ? 'Create Test Series Playlist' : 'Edit Playlist'}
              </h2>
              <button
                type="button"
                onClick={() => setPlaylistModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              {playlistModalError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {playlistModalError}
                </div>
              )}
              {/* Thumbnail Upload */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Playlist Thumbnail (16:9, Cloudinary)
                </label>
                {playlistForm.thumbnailUrl ? (
                  <div className="relative overflow-hidden rounded-xl border border-slate-200 aspect-video bg-slate-100">
                    <img
                      src={playlistForm.thumbnailUrl}
                      alt="Playlist thumbnail preview"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPlaylistForm({ ...playlistForm, thumbnailUrl: '' })}
                      className="absolute right-2 top-2 rounded-lg bg-slate-900/75 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-600"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition hover:border-blue-400 hover:bg-blue-50/40">
                    <Upload className="mb-1.5 h-5 w-5 text-blue-600" />
                    <span className="text-xs font-semibold text-slate-700">
                      {uploadingThumb ? 'Uploading to Cloudinary...' : 'Click to upload thumbnail image'}
                    </span>
                    <span className="mt-0.5 text-[11px] text-slate-500">
                      PNG, JPG or WEBP (16:9 recommended)
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      disabled={uploadingThumb}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        handleThumbnailUpload(file);
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Title</label>
                <input
                  type="text"
                  required
                  value={playlistForm.title}
                  onChange={(e) => setPlaylistForm({ ...playlistForm, title: e.target.value })}
                  placeholder="e.g., JEE Main Full Length Test Series"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Exam</label>
                  <select
                    value={playlistForm.exam}
                    onChange={(e) => setPlaylistForm({ ...playlistForm, exam: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="JEE_MAIN">JEE Main</option>
                    <option value="JEE_ADVANCED">JEE Advanced</option>
                    <option value="NEET">NEET</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Type</label>
                  <select
                    value={playlistForm.seriesType}
                    onChange={(e) =>
                      setPlaylistForm({ ...playlistForm, seriesType: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="FULL_LENGTH">Full Length</option>
                    <option value="PYQ">PYQ</option>
                    <option value="CUSTOM">Custom</option>
                  </select>
                </div>
              </div>

              {/* Access Type & Pricing */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Access Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: 'FREE', label: 'Free' },
                    { value: 'PAID', label: 'Paid (₹)' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setPlaylistForm({ ...playlistForm, accessType: opt.value })
                      }
                      className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        playlistForm.accessType === opt.value
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {playlistForm.accessType === 'PAID' && (
                <div className="space-y-2 rounded-xl border border-blue-100 bg-blue-50/50 p-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Price (₹)
                      </label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={playlistForm.price}
                        onChange={(e) => setPlaylistForm({ ...playlistForm, price: e.target.value })}
                        placeholder="499"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Original Price / MRP (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={playlistForm.originalPrice}
                        onChange={(e) =>
                          setPlaylistForm({ ...playlistForm, originalPrice: e.target.value })
                        }
                        placeholder="999"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] font-medium text-blue-700">
                    Razorpay checkout will charge this exact amount in INR directly from MongoDB.
                  </p>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={playlistForm.description}
                  onChange={(e) =>
                    setPlaylistForm({ ...playlistForm, description: e.target.value })
                  }
                  placeholder="Optional summary shown to students..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={playlistForm.isPublished}
                  onChange={(e) =>
                    setPlaylistForm({ ...playlistForm, isPublished: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                Publish playlist immediately to Student Portal
              </label>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPlaylistModal(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPlaylist || uploadingThumb}
                className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2 text-xs font-bold text-white hover:from-blue-700 hover:to-cyan-700 disabled:opacity-60"
              >
                {savingPlaylist ? 'Saving...' : 'Save Playlist'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Enrollment / Access Control Modal */}
      {accessSeries && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Manage Enrollment — {accessSeries.title}
                </h2>
                <p className="text-xs text-slate-500">
                  Grant or revoke student access by Email or User ID
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAccessSeries(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {accessError && (
              <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {accessError}
              </div>
            )}

            <form onSubmit={handleGrantAccess} className="mb-4 flex gap-2">
              <input
                type="text"
                required
                value={grantEmail}
                onChange={(e) => setGrantEmail(e.target.value)}
                placeholder="Enter student email or User ID..."
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={grantingAccess}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {grantingAccess ? 'Granting...' : 'Grant Access'}
              </button>
            </form>

            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              <p className="text-xs font-semibold text-slate-500">
                Enrolled Students ({(accessSeries.enrolledUsers || []).length})
              </p>
              {(accessSeries.enrolledUsers || []).length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-6 text-center text-xs text-slate-500">
                  No students enrolled yet.
                </p>
              ) : (
                (accessSeries.enrolledUsers || []).map((u) => (
                  <div
                    key={u._id || u}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        {u.name || 'Student'}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {u.email || u._id || u}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeAccess(u._id || u)}
                      className="shrink-0 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                    >
                      Revoke
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Remove Tests Multi-Select Modal */}
      {manageTestsSeries && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[85vh] w-full max-w-xl flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Manage Tests — {manageTestsSeries.title}
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedTestIds.length} tests selected
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManageTestsSeries(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <input
              type="text"
              value={testSearch}
              onChange={(e) => setTestSearch(e.target.value)}
              placeholder="Search tests by title..."
              className="mb-3 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />

            <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
              {tests
                .filter((t) =>
                  t.title.toLowerCase().includes(testSearch.trim().toLowerCase())
                )
                .map((t) => {
                  const checked = selectedTestIds.includes(String(t._id));
                  const targetIsPaid =
                    manageTestsSeries.accessType === 'PAID' ||
                    Number(manageTestsSeries.price || 0) > 0;
                  const oppositePlaylist = seriesList.find(
                    (s) =>
                      String(s._id) !== String(manageTestsSeries._id) &&
                      (s.accessType === 'PAID' || Number(s.price || 0) > 0) !== targetIsPaid &&
                      (s.testIds || []).some((tid) => String(tid._id || tid) === String(t._id))
                  );
                  return (
                    <label
                      key={t._id}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-xs transition ${
                        checked
                          ? 'border-blue-300 bg-blue-50/70'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const id = String(t._id);
                            setSelectedTestIds((prev) =>
                              prev.includes(id)
                                ? prev.filter((x) => x !== id)
                                : [...prev, id]
                            );
                          }}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">{t.title}</p>
                          <p className="text-[11px] text-slate-500">
                            {getExamLabel(t.exam)} • {t.testType} • {t.status}
                          </p>
                          {oppositePlaylist && (
                            <p className="mt-0.5 text-[10px] font-semibold text-amber-700">
                              In {targetIsPaid ? 'Free' : 'Paid'} playlist "{oppositePlaylist.title}" — saving moves it here
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] font-medium text-slate-500">
                        {t.questions?.length || 0} Qs
                      </span>
                    </label>
                  );
                })}
            </div>

            <div className="mt-4 flex justify-end gap-2.5 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setManageTestsSeries(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingTests}
                onClick={handleSaveManagedTests}
                className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2 text-xs font-bold text-white hover:from-blue-700 hover:to-cyan-700 disabled:opacity-60"
              >
                {savingTests ? 'Saving...' : 'Save Tests'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center gap-2.5 text-red-700">
              <Trash2 className="h-5 w-5 shrink-0 text-red-600" />
              <h2 className="text-lg font-bold">Permanent Delete</h2>
            </div>
            <p className="mb-5 text-sm leading-relaxed text-slate-700">
              Permanently delete <strong>{deleteTarget.title}</strong>? This will remove the test
              and its student attempts for everyone and cannot be undone.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handlePermanentDelete}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Yes, Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Leaderboard Modal */}
      {resultsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Leaderboard — {resultsModal.test?.title}
                </h2>
                <p className="text-xs text-slate-500">
                  Total Marks: {resultsModal.test?.totalMarks}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResultsModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loadingResults ? (
              <p className="py-8 text-center text-sm text-slate-500">Loading leaderboard...</p>
            ) : resultsModal.results.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No students have attempted this test yet.
              </p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Rank</th>
                    <th className="px-4 py-2.5">Student</th>
                    <th className="px-4 py-2.5">Score</th>
                    <th className="px-4 py-2.5">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {resultsModal.results.map((r, idx) => (
                    <tr key={r._id}>
                      <td className="px-4 py-2.5 font-bold text-slate-900">#{idx + 1}</td>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-slate-900">{r.studentId?.name || 'Unknown'}</p>
                        <p className="text-xs text-slate-500">{r.studentId?.email}</p>
                        {r.submissionReason === 'TAB_SWITCH_VIOLATION' && (
                          <span className="mt-1 inline-block rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700 ring-1 ring-inset ring-red-200">
                            Auto-Submitted (Tab Switch)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-blue-700">{r.score}</td>
                      <td className="px-4 py-2.5 text-slate-600">{r.accuracy}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
