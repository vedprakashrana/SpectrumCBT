import { useEffect, useState } from 'react';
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
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { ADMIN_NAV_ITEMS } from '../constants/adminNav';
import { apiRequest, getStoredToken } from '../services/api';
import { getExamBadgeClass, getExamLabel } from '../utils/examBadge';

import { API_BASE_URL } from '../services/api';

export default function AdminTests() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tests, setTests] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [resultsModal, setResultsModal] = useState(null);
  const [loadingResults, setLoadingResults] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const handlePermanentDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setError('');
    try {
      await apiRequest(`/admin/tests/${deleteTarget._id}`, { method: 'DELETE' });
      setTests((prev) => prev.filter((t) => t._id !== deleteTarget._id));
      setDeleteTarget(null);
    } catch (err) {
      setError(err.message || 'Failed to delete test');
    } finally {
      setDeleting(false);
    }
  };

  const loadTests = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const data = await apiRequest(`/admin/tests${qs}`);
      setTests(data.tests || []);
    } catch (err) {
      setError(err.message || 'Failed to load tests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTests();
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

  const updateStatus = async (testId, status) => {
    setError('');
    try {
      await apiRequest(`/admin/tests/${testId}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      await loadTests();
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

  return (
    <DashboardLayout
      title="Test Manager"
      subtitle="Review drafts, publish scheduled exams, and export student leaderboards"
      navItems={ADMIN_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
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

        <Link
          to="/admin/json-importer"
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:from-blue-700 hover:to-cyan-700"
        >
          <FileSpreadsheet className="h-4 w-4" />
          Import Test via JSON
        </Link>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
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
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${getExamBadgeClass(t.exam)}`}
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

      {/* Permanent Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center gap-2.5 text-red-700">
              <Trash2 className="h-5 w-5 shrink-0 text-red-600" />
              <h2 className="text-lg font-bold">Permanent Delete</h2>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed mb-5">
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
