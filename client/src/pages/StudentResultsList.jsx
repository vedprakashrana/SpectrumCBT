import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Eye } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { STUDENT_NAV_ITEMS } from '../constants/studentNav';
import { apiRequest } from '../services/api';
import { getExamBadgeClass, getExamLabel } from '../utils/examBadge';

export default function StudentResultsList() {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest('/student/results')
      .then((data) => {
        if (active) setResults(data.results || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load results');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <DashboardLayout
      title="My Results"
      subtitle="Scorecards and detailed question reviews for all submitted tests"
      navItems={STUDENT_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3.5">Test</th>
                <th className="px-6 py-3.5">Exam</th>
                <th className="px-6 py-3.5">Score</th>
                <th className="px-6 py-3.5">Accuracy</th>
                <th className="px-6 py-3.5">Submitted On</th>
                <th className="px-6 py-3.5 text-right">Scorecard</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-slate-500">
                    Loading your results...
                  </td>
                </tr>
              ) : results.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-500">
                    <BarChart3 className="mx-auto mb-2 h-8 w-8 text-slate-400" />
                    You have not submitted any tests yet.
                  </td>
                </tr>
              ) : (
                results.map((r) => (
                  <tr key={r._id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4 font-semibold text-slate-900">
                      {r.testId?.title || 'Mock Test'}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${getExamBadgeClass(r.testId?.exam)}`}
                      >
                        {getExamLabel(r.testId?.exam)}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-bold text-blue-700">
                      {r.score} / {r.testId?.totalMarks || '—'}
                    </td>
                    <td className="px-6 py-4 font-semibold text-emerald-700">{r.accuracy}%</td>
                    <td className="px-6 py-4 text-xs text-slate-500">
                      {r.submittedAt ? new Date(r.submittedAt).toLocaleString() : '—'}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Link
                        to={`/student/results/${r._id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:from-blue-700 hover:to-cyan-700"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View Scorecard
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}
