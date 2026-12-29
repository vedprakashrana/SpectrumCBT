import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Clock,
  FileText,
  Languages,
  ShieldAlert,
  Trophy,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { getExamBadgeClass, getExamLabel } from '../utils/examBadge';

const TYPE_LABELS = {
  MCQ_SINGLE: 'Single-Choice MCQ',
  MCQ_MULTI: 'Multiple-Correct MCQ',
  MultiCorrect: 'Multiple-Correct MCQ',
  NUMERICAL: 'Numerical Value (NVQ)',
};

export default function ExamInstructions() {
  const { testId } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [test, setTest] = useState(null);
  const [alreadyAttempted, setAlreadyAttempted] = useState(false);
  const [canReattempt, setCanReattempt] = useState(true);
  const [nextReattemptAt, setNextReattemptAt] = useState(null);
  const [nextAttemptNumber, setNextAttemptNumber] = useState(1);
  const [existingAttempt, setExistingAttempt] = useState(null);
  const [agreed, setAgreed] = useState(false);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest(`/student/tests/${testId}/instructions`)
      .then((data) => {
        if (!active) return;
        setTest(data.test);
        setAlreadyAttempted(Boolean(data.alreadyAttempted));
        setCanReattempt(data.canReattempt !== false);
        setNextReattemptAt(data.nextReattemptAt || null);
        setNextAttemptNumber(data.nextAttemptNumber || 1);
        setExistingAttempt(data.existingAttempt || null);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load test instructions');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [testId]);

  const handleStartExam = async () => {
    if (!agreed || starting || alreadyAttempted) return;
    setError('');
    setStarting(true);
    try {
      if (typeof document !== 'undefined' && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
      const startData = await apiRequest(`/student/tests/${testId}/start`, {
        method: 'POST',
      });
      navigate(`/exam/${testId}`, {
        replace: true,
        state: { startData },
      });
    } catch (err) {
      setError(err.message || 'Unable to start exam');
      setStarting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600 text-sm">
        Loading test instructions...
      </div>
    );
  }

  if (!test) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
        <div className="max-w-md w-full rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-semibold text-red-700 mb-4">
            {error || 'Test not found'}
          </p>
          <Link
            to="/student/tests"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Test Series
          </Link>
        </div>
      </div>
    );
  }

  const isUpcoming = test.lifecycleStatus === 'upcoming';
  const isCompleted = test.lifecycleStatus === 'completed';

  return (
    <div className="min-h-screen flex flex-col bg-slate-100">
      {/* Top Distraction-Free Header */}
      <header className="sticky top-0 z-30 border-b border-slate-700 bg-slate-900 px-4 py-3 text-white shadow-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/spectrum-logo.jpg"
              alt="Spectrum CBT"
              className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-cyan-400/40"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold tracking-tight text-white sm:text-base">
                Spectrum <span className="text-cyan-400">CBT</span>
              </p>
              <p className="truncate text-[10px] font-medium text-slate-300 sm:text-xs">
                Spectrum Career Institute, Giridih — General Instructions
              </p>
            </div>
          </div>

          <span className="shrink-0 rounded-full bg-cyan-500/20 px-3 py-1 text-[11px] font-semibold text-cyan-300 ring-1 ring-inset ring-cyan-400/30">
            NTA CBT Mode
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-3 py-5 pb-32 sm:px-6 sm:py-6">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}
          </div>
        )}

        {alreadyAttempted && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
              <span>
                {nextReattemptAt
                  ? `Reattempt cooldown active. You can take a practice reattempt after ${new Date(nextReattemptAt).toLocaleString()}.`
                  : 'You have an active or abandoned attempt. Resuming mid-test is not allowed.'}
              </span>
            </div>
            {existingAttempt?.status === 'submitted' && (
              <Link
                to={`/student/results/${existingAttempt._id}`}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                View Result ({existingAttempt.score}/{test.totalMarks})
              </Link>
            )}
          </div>
        )}

        {!alreadyAttempted && canReattempt && nextAttemptNumber > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
            <div className="flex items-center gap-2.5">
              <BookOpen className="h-5 w-5 shrink-0 text-blue-600" />
              <span>
                <strong>Practice Reattempt (Attempt #{nextAttemptNumber})</strong> — your 1st attempt
                score remains your official leaderboard rank.
              </span>
            </div>
          </div>
        )}

        {/* Test Summary Header Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${getExamBadgeClass(test.exam)}`}
            >
              {getExamLabel(test.exam)}
            </span>
            {test.testType === 'PYQ' && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                PYQ {test.year || ''} {test.shift ? `• ${test.shift}` : ''}
              </span>
            )}
            {test.hasHindi && (
              <span className="inline-flex items-center gap-1 rounded-full bg-cyan-50 px-2.5 py-0.5 text-xs font-semibold text-cyan-700">
                <Languages className="h-3.5 w-3.5" />
                English &amp; हिंदी Available
              </span>
            )}
          </div>

          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{test.title}</h1>

          <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-center sm:text-left">
            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5">
              <span className="mx-auto sm:mx-0 flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <FileText className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Total Questions</p>
                <p className="text-sm font-bold text-slate-900">{test.questionCount} Qs</p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5">
              <span className="mx-auto sm:mx-0 flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-50 text-cyan-600">
                <Clock className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Duration</p>
                <p className="text-sm font-bold text-slate-900">{test.durationMinutes} Minutes</p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5">
              <span className="mx-auto sm:mx-0 flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <Trophy className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Total Marks</p>
                <p className="text-sm font-bold text-slate-900">{test.totalMarks} Marks</p>
              </div>
            </div>
          </div>

          {test.subjectSummary?.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {test.subjectSummary.map((s) => (
                <span
                  key={s.subject}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700"
                >
                  <BookOpen className="h-3.5 w-3.5 text-blue-600" />
                  {s.subject}: <strong>{s.count} Qs</strong>
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Strict Single-Attempt Warning */}
        <section className="rounded-2xl border border-red-200 bg-red-50/80 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
            <div className="space-y-1 text-xs sm:text-sm text-red-900">
              <p className="font-bold text-red-800">
                Strict Single-Attempt Policy — Read Carefully
              </p>
              <p>
                Once you click <strong>Start Exam</strong>, the server timer starts immediately.{' '}
                <strong>You cannot pause or resume this test.</strong> Navigating away, closing the
                browser tab, or receiving 3 tab-switch warnings will{' '}
                <strong>automatically submit</strong> your test with your saved answers.
              </p>
            </div>
          </div>
        </section>

        {/* General Instructions + NTA Question Palette Legend */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h2 className="text-base font-bold text-slate-900">General Instructions</h2>
            <ol className="list-decimal pl-5 space-y-2 text-xs sm:text-sm text-slate-700 leading-relaxed">
              <li>
                Total duration of this examination is{' '}
                <strong>{test.durationMinutes} minutes</strong>. The countdown timer at the top
                right displays the remaining time. When the timer reaches{' '}
                <strong>00:00:00</strong>, the exam will submit automatically.
              </li>
              <li>
                Use the subject tabs at the top to switch between sections at any time during the
                exam.
              </li>
              <li>
                For <strong>Numerical Value</strong> questions, use the on-screen virtual numeric
                keypad to enter your answer.
              </li>
              <li>
                Click <strong>Save &amp; Next</strong> to save your answer and move to the next
                question, or <strong>Clear Response</strong> to deselect your chosen option.
              </li>
              <li>
                Questions marked as <strong>Answered &amp; Marked for Review</strong> will be
                considered for evaluation unless cleared before submission.
              </li>
              <li>
                <strong>Anti-Cheating Rule:</strong> 1st tab/window/app switch triggers a final
                warning. <strong>2nd switch auto-submits the test immediately.</strong>
              </li>
              {test.hasHindi && (
                <li>
                  You can switch between <strong>English</strong> and <strong>Hindi</strong>{' '}
                  medium anytime using the language toggle in the top bar.
                </li>
              )}
            </ol>
          </section>

          <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h2 className="text-base font-bold text-slate-900">Question Palette Legend</h2>
            <p className="text-xs text-slate-500">
              The Question Palette on the exam screen uses the following NTA status symbols:
            </p>
            <div className="space-y-2.5 text-xs sm:text-sm">
              <div className="flex items-center gap-3">
                <span className="h-7 w-7 shrink-0 rounded-lg border border-slate-300 bg-slate-200 text-center text-xs font-bold leading-7 text-slate-700">
                  1
                </span>
                <span className="text-slate-700">You have not visited the question yet.</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="h-7 w-7 shrink-0 rounded-lg bg-red-500 text-center text-xs font-bold leading-7 text-white">
                  2
                </span>
                <span className="text-slate-700">You have not answered the question.</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="h-7 w-7 shrink-0 rounded-lg bg-emerald-500 text-center text-xs font-bold leading-7 text-white">
                  3
                </span>
                <span className="text-slate-700">You have answered the question.</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="h-7 w-7 shrink-0 rounded-lg bg-purple-600 text-center text-xs font-bold leading-7 text-white">
                  4
                </span>
                <span className="text-slate-700">
                  You have NOT answered, but marked the question for review.
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="relative h-7 w-7 shrink-0 rounded-lg bg-purple-600 text-center text-xs font-bold leading-7 text-white">
                  5
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-white bg-emerald-400" />
                </span>
                <span className="text-slate-700">
                  Answered &amp; Marked for Review (will be evaluated).
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Dynamic Marking Scheme Table */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-base font-bold text-slate-900">Marking Scheme</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Question Type</th>
                  <th className="px-5 py-3">Questions</th>
                  <th className="px-5 py-3">Correct Answer</th>
                  <th className="px-5 py-3">Incorrect Answer</th>
                  <th className="px-5 py-3">Unattempted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {test.markingSummary?.length > 0 ? (
                  test.markingSummary.map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-5 py-3 font-semibold text-slate-800">
                        {TYPE_LABELS[row.questionType] || row.questionType}
                      </td>
                      <td className="px-5 py-3 text-slate-600">{row.count}</td>
                      <td className="px-5 py-3 font-bold text-emerald-600">+{row.marks}</td>
                      <td className="px-5 py-3 font-bold text-red-600">
                        {row.negativeMarks > 0 ? `-${row.negativeMarks}` : '0'}
                      </td>
                      <td className="px-5 py-3 font-medium text-slate-500">0</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="px-5 py-3 font-semibold text-slate-800">Standard NTA Pattern</td>
                    <td className="px-5 py-3 text-slate-600">{test.questionCount}</td>
                    <td className="px-5 py-3 font-bold text-emerald-600">+4</td>
                    <td className="px-5 py-3 font-bold text-red-600">-1</td>
                    <td className="px-5 py-3 font-medium text-slate-500">0</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Sticky Bottom Declaration Bar */}
      <footer className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md px-4 py-3.5 shadow-[0_-4px_20px_rgba(15,23,42,0.08)]">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={agreed}
              disabled={alreadyAttempted || isUpcoming || isCompleted}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>
              I have read and understood all the instructions and agree that I cannot resume this
              test if I exit.
            </span>
          </label>

          <div className="flex shrink-0 items-center gap-2.5">
            <Link
              to="/student/tests"
              className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Test Series
            </Link>
            <button
              type="button"
              disabled={!agreed || starting || alreadyAttempted || isUpcoming || isCompleted}
              onClick={handleStartExam}
              className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-5 py-2.5 text-xs font-bold text-white shadow-md transition hover:from-blue-700 hover:to-cyan-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {starting ? 'Starting...' : 'Start Exam'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
