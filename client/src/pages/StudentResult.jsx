import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Award,
  Target,
  AlertCircle,
  Trophy,
  Clock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import DashboardLayout from '../components/DashboardLayout';
import MathText from '../components/MathText';
import ZoomableImage from '../components/ZoomableImage';
import { STUDENT_NAV_ITEMS } from '../constants/studentNav';
import { apiRequest } from '../services/api';

export default function StudentResult() {
  const { attemptId } = useParams();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest(`/student/attempts/${attemptId}/result`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load result');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attemptId]);

  const subjectChartData = data?.attempt?.subjectBreakdown
    ? Object.entries(data.attempt.subjectBreakdown).map(([subject, stats]) => ({
        subject,
        score: stats.score,
        maxMarks: stats.maxMarks,
      }))
    : [];

  return (
    <DashboardLayout
      title="Test Scorecard & Review"
      subtitle={data?.test?.title || 'Scorecard & Detailed Solutions'}
      navItems={STUDENT_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Calculating scorecard...
        </div>
      ) : data ? (
        <div className="space-y-6">
          {/* Institute Scorecard Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-cyan-950 p-5 text-white shadow-sm">
            <div className="flex items-center gap-3.5">
              <img
                src="/spectrum-logo.jpg"
                alt="Spectrum Career Institute, Giridih"
                className="h-12 w-12 rounded-full object-cover ring-2 ring-cyan-400/50"
              />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                  Spectrum Career Institute, Giridih — Spectrum CBT
                </p>
                <h2 className="text-lg font-bold">{data.test.title}</h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 print:hidden"
            >
              Print / Save Scorecard PDF
            </button>
          </div>

          {/* Auto-Submitted Notice */}
          {data.attempt.autoSubmitted &&
            data.attempt.submissionReason === 'TAB_SWITCH_VIOLATION' && (
              <div className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-3.5 text-sm font-semibold text-red-800">
                <AlertCircle className="h-5 w-5 shrink-0 text-red-600" />
                <span>Exam auto-submitted due to repeated tab/window switching.</span>
              </div>
            )}

          {/* Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                <span>Total Score</span>
                <Award className="h-5 w-5 text-blue-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {data.attempt.score} / {data.test.totalMarks}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                <span>Accuracy</span>
                <Target className="h-5 w-5 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-emerald-700">{data.attempt.accuracy}%</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                <span>Negative Marks Lost</span>
                <AlertCircle className="h-5 w-5 text-red-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-red-600">-{data.negativeMarksLost}</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                <span>Tab Warnings</span>
                <Trophy className="h-5 w-5 text-amber-500" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {data.attempt.tabSwitchWarnings || 0}
              </p>
            </div>
          </div>

          {/* Subject Breakdown + Leaderboard */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h3 className="mb-4 text-base font-bold text-slate-900">Subject-wise Score</h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subjectChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="subject" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="score" fill="#0284c7" radius={[6, 6, 0, 0]} name="Your Score" />
                    <Bar dataKey="maxMarks" fill="#cbd5e1" radius={[6, 6, 0, 0]} name="Max Marks" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h3 className="mb-4 text-base font-bold text-slate-900">Leaderboard</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Rank</th>
                      <th className="px-3 py-2">Student</th>
                      <th className="px-3 py-2">Score</th>
                      <th className="px-3 py-2">Accuracy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.leaderboard.map((row, idx) => (
                      <tr key={row._id}>
                        <td className="px-3 py-2 font-bold">#{idx + 1}</td>
                        <td className="px-3 py-2">{row.studentId?.name || 'Student'}</td>
                        <td className="px-3 py-2 font-semibold text-blue-700">{row.score}</td>
                        <td className="px-3 py-2 text-slate-600">{row.accuracy}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Question-by-Question Review */}
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Question-by-Question Review</h3>
            {data.review.map((item, idx) => {
              const q = item.question;
              return (
                <div
                  key={q._id}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
                        Q{idx + 1}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          !item.attempted
                            ? 'bg-slate-100 text-slate-600'
                            : item.isCorrect
                              ? 'bg-emerald-50 text-emerald-700'
                              : item.isPartial || item.marksAwarded > 0
                                ? 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200'
                                : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {!item.attempted
                          ? 'Skipped (0)'
                          : item.isCorrect
                            ? `Correct (+${item.marksAwarded})`
                            : item.isPartial || item.marksAwarded > 0
                              ? `Partial (+${item.marksAwarded})`
                              : `Incorrect (${item.marksAwarded})`}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                        <Clock className="h-3.5 w-3.5" />
                        {item.timeSpentSeconds}s spent
                      </span>
                    </div>
                  </div>

                  <div className="text-sm text-slate-900 mb-3 space-y-2.5">
                    <MathText text={q.questionText} />
                    {q.questionImageUrl && (
                      <div>
                        <ZoomableImage src={q.questionImageUrl} alt="Question diagram" className="max-h-56" />
                      </div>
                    )}
                    {q.options?.length > 0 && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-1">
                        {q.options.map((opt, optIdx) => {
                          const label = String.fromCharCode(65 + optIdx);
                          const optImg = q.optionImages?.[optIdx];
                          return (
                            <div
                              key={label}
                              className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs space-y-1.5"
                            >
                              <div>
                                <strong className="mr-1.5">{label}.</strong>
                                <MathText text={opt} />
                              </div>
                              {optImg && (
                                <ZoomableImage src={optImg} alt={`Option ${label}`} className="max-h-28" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl bg-slate-50 p-3.5 text-xs space-y-1.5">
                    <p>
                      <span className="font-semibold text-slate-700">Your Answer: </span>
                      <span className="font-bold">
                        {item.attempted
                          ? Array.isArray(item.response)
                            ? item.response.join(', ')
                            : String(item.response)
                          : 'Not Attempted'}
                      </span>
                      <span className="mx-2 text-slate-300">|</span>
                      <span className="font-semibold text-slate-700">Correct Answer: </span>
                      <span className="font-bold text-emerald-700">
                        {Array.isArray(q.correctAnswer)
                          ? q.correctAnswer.join(', ')
                          : String(q.correctAnswer)}
                      </span>
                    </p>
                    {(q.solution || q.solutionImageUrl) && (
                      <div className="text-slate-600 pt-1.5 border-t border-slate-200/70 space-y-2">
                        {q.solution && (
                          <div>
                            <span className="font-semibold text-slate-800">Solution: </span>
                            <MathText text={q.solution} />
                          </div>
                        )}
                        {q.solutionImageUrl && (
                          <div>
                            <ZoomableImage src={q.solutionImageUrl} alt="Solution diagram" className="max-h-52" />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
