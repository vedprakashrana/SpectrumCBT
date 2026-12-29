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
  });
  const [savingPlaylist, setSavingPlaylist] = useState(false);

  const [manageTestsSeries, setManageTestsSeries] = useState(null); // series object
  const [selectedTestIds, setSelectedTestIds] = useState([]);
  const [testSearch, setTestSearch] = useState('');
  const [savingTests, setSavingTests] = useState(false);
  const [autoGrouping, setAutoGrouping] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const [testsData, seriesData] = await Promise.all([
        apiRequest(`/admin/tests${qs}`),
        apiRequest('/admin/test-series'),
      ]);
      setTests(testsData.tests || []);
      setSeriesList(seriesData.series || []);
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
    setPlaylistForm({
      title: '',
      exam: 'JEE_MAIN',
      seriesType: 'FULL_LENGTH',
      description: '',
      isPublished: true,
    });
    setPlaylistModal({ mode: 'create' });
  };

  const openEditPlaylist = (series) => {
    setPlaylistForm({
      title: series.title,
      exam: series.exam,
      seriesType: series.seriesType || 'FULL_LENGTH',
      description: series.description || '',
      isPublished: series.isPublished !== false,
    });
    setPlaylistModal({ mode: 'edit', series });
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
        setSeriesList((prev) => [...prev, data.series]);
      } else {
        const data = await apiRequest(`/admin/test-series/${playlistModal.series._id}`, {
          method: 'PUT',
          body: JSON.stringify(playlistForm),
        });
        setSeriesList((prev) =>
          prev.map((s) => (s._id === data.series._id ? data.series : s))
        );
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
      setSeriesList((prev) =>
        prev.map((s) => (s._id === data.series._id ? data.series : s))
      );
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
                      </div>

                      <div className="flex items-center gap-1.5">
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

      {/* Create / Edit Playlist Modal */}
      {playlistModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSavePlaylist}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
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
                disabled={savingPlaylist}
                className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2 text-xs font-bold text-white hover:from-blue-700 hover:to-cyan-700 disabled:opacity-60"
              >
                {savingPlaylist ? 'Saving...' : 'Save Playlist'}
              </button>
            </div>
          </form>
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
