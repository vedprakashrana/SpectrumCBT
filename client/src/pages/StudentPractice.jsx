import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Sliders,
  Lock,
  Play,
  Layers,
  Clock,
  Crown,
  X,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { STUDENT_NAV_ITEMS } from '../constants/studentNav';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';

const EXAMS = [
  { id: 'JEE_MAIN', label: 'JEE Main', presetQs: 75 },
  { id: 'JEE_ADVANCED', label: 'JEE Advanced', presetQs: 54 },
  { id: 'NEET', label: 'NEET', presetQs: 180 },
];

export default function StudentPractice() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [exam, setExam] = useState(user?.targetExam === 'NEET' ? 'NEET' : 'JEE_MAIN');
  const [mode, setMode] = useState('chapter'); // 'chapter' | 'part' | 'full_mock'
  const [meta, setMeta] = useState({
    isPremium: false,
    isEnabled: true,
    priceInr: 99,
    compareAtPriceInr: null,
    offerLabel: '',
    offerEndsAt: null,
    offerActive: false,
    dailyLimit: 0,
    usedToday: 0,
    remainingToday: 0,
    maxQuestions: 180,
    checkoutState: 'none',
    subjects: [],
    recentPracticeTests: [],
  });

  const [selectedSubjects, setSelectedSubjects] = useState([]);
  const [selectedChapters, setSelectedChapters] = useState([]);
  const [difficulty, setDifficulty] = useState('all');
  const [questionCount, setQuestionCount] = useState(15);
  const [pyqOnly, setPyqOnly] = useState(false);
  const [year, setYear] = useState('');
  const [timerEnabled, setTimerEnabled] = useState(true);

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  const loadMeta = async (targetExam) => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/practice/meta?exam=${targetExam}`);
      setMeta(data);
      if (data.subjects?.length > 0) {
        const firstSub = data.subjects[0];
        setSelectedSubjects([firstSub.subject]);
        setSelectedChapters(
          firstSub.chapters?.length > 0 ? [firstSub.chapters[0].chapter] : []
        );
      } else {
        setSelectedSubjects([]);
        setSelectedChapters([]);
      }
    } catch (err) {
      setError(err.message || 'Failed to load practice options');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMeta(exam);
  }, [exam]);

  const availableChapters = useMemo(() => {
    const list = [];
    for (const s of meta.subjects || []) {
      if (selectedSubjects.length === 0 || selectedSubjects.includes(s.subject)) {
        for (const ch of s.chapters || []) {
          list.push({ subject: s.subject, ...ch });
        }
      }
    }
    return list;
  }, [meta.subjects, selectedSubjects]);

  const handleUnlockRazorpay = async () => {
    if (paying) return;
    setPaying(true);
    setToast(null);
    setError('');
    try {
      const orderData = await apiRequest('/payments/razorpay/create-order', {
        method: 'POST',
        body: JSON.stringify({ purchaseType: 'PRACTICE_BUILDER' }),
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
        description: 'Custom Practice Test Builder (Premium)',
        order_id: orderData.orderId,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
        },
        theme: { color: '#2563eb' },
        modal: {
          ondismiss: () => {
            setPaying(false);
            apiRequest('/payments/razorpay/cancel', {
              method: 'POST',
              body: JSON.stringify({
                orderId: orderData.orderId,
                status: 'CANCELLED',
                reason: 'Checkout closed by student',
              }),
            }).catch(() => {});
            setToast({ type: 'error', message: 'Payment cancelled. You can retry anytime.' });
            setMeta((prev) => ({ ...prev, checkoutState: 'cancelled' }));
          },
        },
        handler: async (response) => {
          try {
            await apiRequest('/payments/razorpay/verify', {
              method: 'POST',
              body: JSON.stringify({
                ...response,
                purchaseType: 'PRACTICE_BUILDER',
              }),
            });
            await loadMeta(exam);
            setToast({
              type: 'success',
              message: 'Custom Practice Test Builder is now unlocked!',
            });
          } catch (err) {
            const refreshed = await apiRequest(`/practice/meta?exam=${exam}`).catch(() => null);
            if (refreshed?.isPremium) {
              setMeta(refreshed);
              setToast({
                type: 'success',
                message: 'Payment confirmed! Custom Practice Test Builder unlocked.',
              });
              return;
            }
            setToast({ type: 'error', message: err.message || 'Payment verification failed' });
          } finally {
            setPaying(false);
          }
        },
      });
      rzp.on('payment.failed', (resp) => {
        setPaying(false);
        const msg = resp?.error?.description || 'Payment failed. Please try again.';
        apiRequest('/payments/razorpay/cancel', {
          method: 'POST',
          body: JSON.stringify({
            orderId: orderData.orderId,
            status: 'FAILED',
            reason: msg,
          }),
        }).catch(() => {});
        setToast({ type: 'error', message: msg });
        setMeta((prev) => ({ ...prev, checkoutState: 'failed' }));
      });
      rzp.open();
    } catch (err) {
      setPaying(false);
      setToast({ type: 'error', message: err.message || 'Unable to start Razorpay checkout' });
    }
  };

  const handleModeSelect = (nextMode) => {
    setMode(nextMode);
    if (nextMode === 'full_mock') {
      const preset = EXAMS.find((e) => e.id === exam)?.presetQs || 75;
      setQuestionCount(preset);
    } else if (nextMode === 'chapter') {
      if (selectedSubjects.length > 1) setSelectedSubjects(selectedSubjects.slice(0, 1));
      if (selectedChapters.length > 1) setSelectedChapters(selectedChapters.slice(0, 1));
    }
  };

  const toggleSubject = (subj) => {
    if (mode === 'chapter') {
      setSelectedSubjects([subj]);
      const found = (meta.subjects || []).find((s) => s.subject === subj);
      setSelectedChapters(found?.chapters?.[0] ? [found.chapters[0].chapter] : []);
      return;
    }
    setSelectedSubjects((prev) =>
      prev.includes(subj) ? prev.filter((x) => x !== subj) : [...prev, subj]
    );
  };

  const toggleChapter = (chap) => {
    if (mode === 'chapter') {
      setSelectedChapters([chap]);
      return;
    }
    setSelectedChapters((prev) =>
      prev.includes(chap) ? prev.filter((x) => x !== chap) : [...prev, chap]
    );
  };

  const handleGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    setError('');
    try {
      const data = await apiRequest('/practice/generate', {
        method: 'POST',
        body: JSON.stringify({
          exam,
          mode,
          subjects: selectedSubjects,
          chapters: selectedChapters,
          difficulty,
          questionCount,
          pyqOnly,
          year: pyqOnly ? year : '',
          timerEnabled,
        }),
      });

      navigate(`/exam/${data.testId}`, { state: { startData: data.startData } });
    } catch (err) {
      setError(err.message || 'Failed to generate custom practice test');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <DashboardLayout
      title="Custom Practice Builder"
      subtitle="Build targeted Chapter-wise, Part-wise & Full Mock practice sessions from the Question Bank"
      navItems={STUDENT_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          {(difficulty !== 'all' || pyqOnly) && (
            <button
              type="button"
              onClick={() => {
                setDifficulty('all');
                setPyqOnly(false);
                setYear('');
                setError('');
              }}
              className="rounded-lg border border-red-300 bg-white px-3 py-1 text-xs font-bold text-red-700 hover:bg-red-100"
            >
              Reset Filters
            </button>
          )}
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
          <button type="button" onClick={() => setToast(null)} className="rounded p-1 hover:bg-black/5">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {!loading && !meta.isPremium ? (
        /* Strict Premium Paywall Preview */
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-cyan-950 p-6 text-white shadow-md sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold text-amber-200 ring-1 ring-inset ring-amber-300/40">
                <Crown className="h-3.5 w-3.5" />
                Premium Feature
              </span>
              {meta.offerActive && meta.offerLabel && (
                <span className="inline-flex items-center rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-bold text-emerald-200 ring-1 ring-inset ring-emerald-300/40">
                  {meta.offerLabel}
                </span>
              )}
            </div>
            <h2 className="mt-3 flex flex-wrap items-baseline gap-2 text-2xl font-extrabold">
              <span>Unlock Custom Practice Test Builder — ₹{meta.priceInr}</span>
              {meta.compareAtPriceInr > meta.priceInr && (
                <span className="text-base font-semibold text-slate-400 line-through">
                  ₹{meta.compareAtPriceInr}
                </span>
              )}
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Practice any chapter, combine multiple subjects, or simulate full NTA-pattern JEE Main,
              JEE Advanced &amp; NEET mocks directly from our Question Bank with KaTeX &amp; diagrams.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { title: 'Chapter-wise', desc: 'Drill weak NCERT chapters with custom question counts' },
                { title: 'Part-wise', desc: 'Combine multiple chapters & subjects in one test' },
                { title: 'Custom Full Mock', desc: '75 / 54 / 180 Qs presets + PYQ & untimed modes' },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-white/15 bg-white/10 p-3.5 text-xs"
                >
                  <p className="flex items-center gap-1.5 font-bold text-cyan-200">
                    <Lock className="h-3.5 w-3.5" />
                    {item.title}
                  </p>
                  <p className="mt-1 text-slate-300">{item.desc}</p>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={paying || !meta.isEnabled}
                onClick={handleUnlockRazorpay}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:from-blue-600 hover:to-cyan-600 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                {!meta.isEnabled
                  ? 'Currently Unavailable'
                  : paying
                    ? 'Opening Razorpay...'
                    : (
                        <>
                          <span>
                            {meta.checkoutState === 'failed' || meta.checkoutState === 'cancelled'
                              ? `Retry Payment — ₹${meta.priceInr}`
                              : `Unlock Custom Practice — ₹${meta.priceInr}`}
                          </span>
                          {meta.compareAtPriceInr > meta.priceInr && (
                            <span className="line-through text-white/75 font-medium">
                              ₹{meta.compareAtPriceInr}
                            </span>
                          )}
                        </>
                      )}
              </button>
              <Link
                to="/student/tests"
                className="rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-xs font-semibold text-white hover:bg-white/15"
              >
                Or Unlock Any Paid Test Series
              </Link>
            </div>
          </div>
        </div>
      ) : (
        /* Full Premium Custom Practice Builder */
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-cyan-950 p-4 text-white shadow-sm sm:p-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-200 ring-1 ring-inset ring-amber-300/40">
                  <Crown className="h-3 w-3" />
                  Premium Unlocked
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200">
                  Used Today: {meta.usedToday} / {meta.dailyLimit}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-300 sm:text-sm">
                Chapter-wise, Part-wise &amp; Custom Full Mocks (up to 180 Qs, {meta.dailyLimit} tests/day).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-5 lg:col-span-2">
              {/* Step 1: Exam & Mode */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="mb-3 text-sm font-bold text-slate-900">
                  1. Select Exam &amp; Practice Mode
                </h2>

                <div className="mb-4 flex flex-wrap gap-2">
                  {EXAMS.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => setExam(ex.id)}
                      className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                        exam === ex.id
                          ? 'bg-[#0f3460] text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {[
                    { id: 'chapter', title: 'Chapter-wise', desc: 'Single subject & chapter' },
                    { id: 'part', title: 'Part-wise', desc: 'Multi-chapter / multi-subject' },
                    { id: 'full_mock', title: 'Custom Full Mock', desc: 'NTA full syllabus preset' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleModeSelect(m.id)}
                      className={`rounded-xl border p-3.5 text-left transition ${
                        mode === m.id
                          ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">{m.title}</span>
                        {mode === m.id && <CheckCircle2 className="h-4 w-4 text-blue-600" />}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">{m.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 2: Subject & Chapter Selection */}
              {mode !== 'full_mock' && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <h2 className="mb-3 text-sm font-bold text-slate-900">
                    2. Choose Subject{mode === 'part' ? 's' : ''} &amp; Chapter
                    {mode === 'part' ? 's' : ''}
                  </h2>

                  {loading ? (
                    <p className="text-xs text-slate-500">Loading Question Bank chapters...</p>
                  ) : meta.subjects.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No questions found in Question Bank for {exam}.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      <div>
                        <p className="mb-1.5 text-xs font-semibold text-slate-600">Subjects</p>
                        <div className="flex flex-wrap gap-2">
                          {meta.subjects.map((s) => {
                            const active = selectedSubjects.includes(s.subject);
                            return (
                              <button
                                key={s.subject}
                                type="button"
                                onClick={() => toggleSubject(s.subject)}
                                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                                  active
                                    ? 'border-blue-600 bg-blue-600 text-white'
                                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                {s.subject} ({s.totalCount})
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <p className="mb-1.5 text-xs font-semibold text-slate-600">
                          Chapters ({availableChapters.length})
                        </p>
                        <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                          {availableChapters.map((ch) => {
                            const active = selectedChapters.includes(ch.chapter);
                            return (
                              <button
                                key={`${ch.subject}-${ch.chapter}`}
                                type="button"
                                onClick={() => toggleChapter(ch.chapter)}
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                                  active
                                    ? 'border-cyan-600 bg-cyan-600 text-white'
                                    : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                                }`}
                              >
                                {ch.chapter} ({ch.count})
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Step 3: Options */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="mb-3 text-sm font-bold text-slate-900">
                  {mode === 'full_mock' ? '2.' : '3.'} Question Count &amp; Options
                </h2>

                <div className="space-y-4">
                  {mode !== 'full_mock' && (
                    <div>
                      <p className="mb-1.5 text-xs font-semibold text-slate-600">
                        Number of Questions (Max 180)
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {[10, 15, 30, 45, 75, 90, 180].map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setQuestionCount(cnt)}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                              questionCount === cnt
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {cnt} Qs
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-slate-600">Difficulty</p>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { id: 'all', label: 'Mixed' },
                        { id: 'easy', label: 'Easy' },
                        { id: 'medium', label: 'Medium' },
                        { id: 'hard', label: 'Hard' },
                      ].map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setDifficulty(d.id)}
                          className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold ${
                            difficulty === d.id
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2">
                    <label className="flex cursor-pointer items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-800">PYQ Filter Only</p>
                        <p className="text-[11px] text-slate-500">Previous Year Questions</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={pyqOnly}
                        onChange={(e) => setPyqOnly(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                    </label>

                    <label className="flex cursor-pointer items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-800">Strict CBT Timer</p>
                        <p className="text-[11px] text-slate-500">Uncheck for untimed practice</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={timerEnabled}
                        onChange={(e) => setTimerEnabled(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                    </label>

                    {pyqOnly && (
                      <div className="sm:col-span-2">
                        <select
                          value={year}
                          onChange={(e) => setYear(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                        >
                          <option value="">All PYQ Years</option>
                          {['2026', '2025', '2024', '2023'].map((yr) => (
                            <option key={yr} value={yr}>
                              {yr}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={generating || loading || meta.remainingToday <= 0}
                  onClick={handleGenerate}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 py-3 text-sm font-bold text-white shadow-sm transition hover:from-blue-700 hover:to-cyan-700 disabled:opacity-60"
                >
                  <Play className="h-4 w-4" />
                  {meta.remainingToday <= 0
                    ? `Daily Limit Reached (${meta.dailyLimit}/${meta.dailyLimit})`
                    : generating
                      ? 'Generating Practice Test...'
                      : 'Generate & Start Practice Test'}
                </button>
              </div>
            </div>

            {/* Right Column: Summary & Recent Practice Tests */}
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-3 flex items-center gap-2">
                  <Sliders className="h-4 w-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-900">Session Summary</h3>
                </div>
                <div className="space-y-2 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>Exam</span>
                    <span className="font-bold text-slate-900">{exam.replace('_', ' ')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Mode</span>
                    <span className="font-bold capitalize text-slate-900">
                      {mode.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Target Questions</span>
                    <span className="font-bold text-slate-900">{questionCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Remaining Today</span>
                    <span className="font-bold text-blue-700">
                      {meta.remainingToday} / {meta.dailyLimit}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-3 flex items-center gap-2">
                  <Layers className="h-4 w-4 text-cyan-600" />
                  <h3 className="text-sm font-bold text-slate-900">Recent Custom Practice</h3>
                </div>
                {meta.recentPracticeTests.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No custom practice sessions generated yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {meta.recentPracticeTests.map((pt) => (
                      <div
                        key={pt._id}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
                      >
                        <p className="font-semibold text-slate-900">{pt.title}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {pt.questionCount} Qs • {pt.durationMinutes} mins •{' '}
                          {new Date(pt.createdAt).toLocaleDateString('en-IN')}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </DashboardLayout>
  );
}
