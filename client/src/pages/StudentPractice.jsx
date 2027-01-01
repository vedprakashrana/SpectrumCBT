import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Sliders,
  Lock,
  Sparkles,
  Play,
  Layers,
  Clock,
  Crown,
  X,
  ArrowRight,
  CheckCircle2,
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
    dailyLimit: 1,
    usedToday: 0,
    remainingToday: 1,
    maxQuestions: 15,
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
  const [error, setError] = useState('');
  const [upgradeModal, setUpgradeModal] = useState(''); // reason message

  const loadMeta = async (targetExam) => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/practice/meta?exam=${targetExam}`);
      setMeta(data);
      if (data.subjects?.length > 0) {
        const firstSub = data.subjects[0];
        setSelectedSubjects([firstSub.subject]);
        if (firstSub.chapters?.length > 0) {
          setSelectedChapters([firstSub.chapters[0].chapter]);
        } else {
          setSelectedChapters([]);
        }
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

  const handleModeSelect = (nextMode) => {
    if (!meta.isPremium && nextMode !== 'chapter') {
      setUpgradeModal(
        'Part-wise (multi-chapter) and Custom Full Mock tests are unlocked with any Spectrum CBT Paid Test Series or Notes Playlist.'
      );
      return;
    }
    setMode(nextMode);
    if (nextMode === 'full_mock') {
      const preset = EXAMS.find((e) => e.id === exam)?.presetQs || 75;
      setQuestionCount(preset);
    } else if (nextMode === 'chapter') {
      if (selectedSubjects.length > 1) setSelectedSubjects(selectedSubjects.slice(0, 1));
      if (selectedChapters.length > 1) setSelectedChapters(selectedChapters.slice(0, 1));
      if (!meta.isPremium && questionCount > 15) setQuestionCount(15);
    }
  };

  const handleSelectCount = (count) => {
    if (!meta.isPremium && count > 15) {
      setUpgradeModal(
        'Free users can generate up to 15 questions per Chapter-wise test. Unlock Premium for up to 180 questions per test.'
      );
      return;
    }
    setQuestionCount(count);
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
    if (meta.remainingToday <= 0) {
      setUpgradeModal(
        meta.isPremium
          ? `You have reached today's safety limit of ${meta.dailyLimit} custom tests. Come back tomorrow!`
          : 'You have used your 1 free Chapter-wise test for today. Unlock any paid Test Series or Notes Playlist for 10 custom tests/day.'
      );
      return;
    }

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
          pyqOnly: meta.isPremium ? pyqOnly : false,
          year: meta.isPremium && pyqOnly ? year : '',
          timerEnabled: meta.isPremium ? timerEnabled : true,
        }),
      });

      navigate(`/exam/${data.testId}`, { state: { startData: data.startData } });
    } catch (err) {
      const msg = err.message || 'Failed to generate custom practice test';
      if (msg.toLowerCase().includes('upgrade') || msg.toLowerCase().includes('free plan')) {
        setUpgradeModal(msg);
      } else {
        setError(msg);
      }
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
      {/* Freemium Status Banner */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-cyan-950 p-4 text-white shadow-sm sm:p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                meta.isPremium
                  ? 'bg-amber-400/20 text-amber-200 ring-1 ring-inset ring-amber-300/40'
                  : 'bg-cyan-500/20 text-cyan-200 ring-1 ring-inset ring-cyan-400/30'
              }`}
            >
              {meta.isPremium ? (
                <>
                  <Crown className="h-3 w-3" />
                  Premium Unlocked
                </>
              ) : (
                'Free Plan'
              )}
            </span>
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200">
              Used Today: {meta.usedToday} / {meta.dailyLimit}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-300 sm:text-sm">
            {meta.isPremium
              ? 'All modes unlocked: Chapter-wise, Part-wise & Custom Full Mocks (up to 180 Qs, 10 tests/day).'
              : 'Free Plan includes 1 Chapter-wise test/day (max 15 Qs). Upgrade any paid plan to unlock all modes.'}
          </p>
        </div>

        {!meta.isPremium && (
          <Link
            to="/student/tests"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 px-4 py-2 text-xs font-bold text-white hover:from-blue-600 hover:to-cyan-600"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Upgrade to Premium
          </Link>
        )}
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left/Main Builder Form */}
        <div className="space-y-5 lg:col-span-2">
          {/* Step 1: Exam & Mode */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 text-sm font-bold text-slate-900">1. Select Exam &amp; Practice Mode</h2>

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
                {
                  id: 'chapter',
                  title: 'Chapter-wise',
                  desc: 'Single subject & chapter',
                  locked: false,
                },
                {
                  id: 'part',
                  title: 'Part-wise',
                  desc: 'Multi-chapter / multi-subject',
                  locked: !meta.isPremium,
                },
                {
                  id: 'full_mock',
                  title: 'Custom Full Mock',
                  desc: 'NTA full syllabus preset',
                  locked: !meta.isPremium,
                },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleModeSelect(m.id)}
                  className={`relative rounded-xl border p-3.5 text-left transition ${
                    mode === m.id
                      ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{m.title}</span>
                    {m.locked ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        <Lock className="h-2.5 w-2.5" />
                        PRO
                      </span>
                    ) : mode === m.id ? (
                      <CheckCircle2 className="h-4 w-4 text-blue-600" />
                    ) : null}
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
                2. Choose Subject{mode === 'part' ? 's' : ''} &amp; Chapter{mode === 'part' ? 's' : ''}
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

          {/* Step 3: Questions, Difficulty & Premium Options */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 text-sm font-bold text-slate-900">
              {mode === 'full_mock' ? '2.' : '3.'} Question Count &amp; Options
            </h2>

            <div className="space-y-4">
              {mode !== 'full_mock' && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-slate-600">
                    Number of Questions (Max {meta.maxQuestions})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[5, 10, 15, 30, 45, 75].map((cnt) => {
                      const locked = !meta.isPremium && cnt > 15;
                      return (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => handleSelectCount(cnt)}
                          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            questionCount === cnt
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {cnt} Qs
                          {locked && <Lock className="h-3 w-3 text-amber-600" />}
                        </button>
                      );
                    })}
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

              {/* Premium-only PYQ & Timer Controls */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-800">PYQ Filter Only</p>
                    <p className="text-[11px] text-slate-500">Previous Year Questions</p>
                  </div>
                  {meta.isPremium ? (
                    <input
                      type="checkbox"
                      checked={pyqOnly}
                      onChange={(e) => setPyqOnly(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setUpgradeModal('PYQ-only filtering is a Premium feature.')
                      }
                      className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800"
                    >
                      <Lock className="h-2.5 w-2.5" />
                      PRO
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-800">Strict CBT Timer</p>
                    <p className="text-[11px] text-slate-500">Toggle off for untimed practice</p>
                  </div>
                  {meta.isPremium ? (
                    <input
                      type="checkbox"
                      checked={timerEnabled}
                      onChange={(e) => setTimerEnabled(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      <Clock className="h-2.5 w-2.5" />
                      Timed
                    </span>
                  )}
                </div>

                {meta.isPremium && pyqOnly && (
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
              disabled={generating || loading}
              onClick={handleGenerate}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 py-3 text-sm font-bold text-white shadow-sm transition hover:from-blue-700 hover:to-cyan-700 disabled:opacity-60"
            >
              <Play className="h-4 w-4" />
              {generating ? 'Generating Practice Test...' : 'Generate & Start Practice Test'}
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

      {/* Upgrade Modal */}
      {upgradeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-slate-900">
                <Crown className="h-5 w-5 text-amber-500" />
                <h2 className="text-base font-bold">Unlock Premium Custom Practice</h2>
              </div>
              <button
                type="button"
                onClick={() => setUpgradeModal('')}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-sm text-slate-700">{upgradeModal}</p>

            <ul className="mt-4 space-y-1.5 rounded-xl border border-blue-100 bg-blue-50/60 p-3.5 text-xs text-slate-700">
              <li>• Up to 10 custom practice tests per day</li>
              <li>• Part-wise (multi-chapter) &amp; Custom Full Mock presets</li>
              <li>• Up to 180 questions, PYQ Year filter &amp; Untimed mode</li>
            </ul>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Link
                to="/student/notes"
                onClick={() => setUpgradeModal('')}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                View Notes Plans
              </Link>
              <Link
                to="/student/tests"
                onClick={() => setUpgradeModal('')}
                className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2 text-xs font-bold text-white hover:from-blue-700 hover:to-cyan-700"
              >
                Explore Paid Test Series
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
