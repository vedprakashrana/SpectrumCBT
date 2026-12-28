import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Loader2, Sliders, BookOpen, Info } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { ADMIN_NAV_ITEMS } from '../constants/adminNav';
import { getStoredToken } from '../services/api';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const EXAMS = [
  { value: 'JEE_MAIN', label: 'JEE Main (Paper 1 – B.E./B.Tech)' },
  { value: 'JEE_ADVANCED', label: 'JEE Advanced' },
  { value: 'NEET', label: 'NEET (UG)' },
];

const TEST_TYPES = [
  { value: 'CHAPTER_TEST', label: 'Chapter-wise Weekly' },
  { value: 'PART_TEST', label: 'Part Test' },
  { value: 'FULL_MOCK', label: 'Full Mock Test' },
  { value: 'PYQ', label: 'PYQ Pattern' },
];

const FULL_MOCK_PATTERNS = {
  JEE_MAIN: {
    subject: 'Physics, Chemistry, Mathematics',
    chapter: 'Full Syllabus (All Chapters)',
    count: 75,
    durationMinutes: 180,
    badge: '75 Qs (25/subject: 20 MCQs + 5 NVQs) • 180 mins • +4 / -1 for MCQs & NVQs',
  },
  NEET: {
    subject: 'Physics, Chemistry, Biology (Botany & Zoology)',
    chapter: 'Full Syllabus (All Chapters)',
    count: 180,
    durationMinutes: 180,
    badge: '180 Qs (45 Phy + 45 Chem + 90 Bio, Single-Correct MCQs) • 180 mins • +4 / -1',
  },
  JEE_ADVANCED: {
    subject: 'Physics, Chemistry, Mathematics',
    chapter: 'Full Syllabus (All Chapters)',
    count: 54,
    durationMinutes: 180,
    badge: '54 Qs (18/subject: Single, Multi, Integer & Match-the-List) • 180 mins • Partial/Full/Negative marking',
  },
};

export default function AdminAiGenerator() {
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [exam, setExam] = useState('JEE_MAIN');
  const [testType, setTestType] = useState('CHAPTER_TEST');
  const [paperVariant, setPaperVariant] = useState('Paper 1');
  const [subject, setSubject] = useState('Physics');
  const [chapter, setChapter] = useState('Electrostatics');
  const [count, setCount] = useState(5);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [easy, setEasy] = useState(30);
  const [medium, setMedium] = useState(50);
  const [hard, setHard] = useState(20);
  const [topicNotes, setTopicNotes] = useState('');

  const [generating, setGenerating] = useState(false);
  const [progressInfo, setProgressInfo] = useState(null);
  const [error, setError] = useState('');

  const isFullMock = testType === 'FULL_MOCK';
  const pattern = FULL_MOCK_PATTERNS[exam];

  useEffect(() => {
    if (testType === 'FULL_MOCK' && FULL_MOCK_PATTERNS[exam]) {
      const p = FULL_MOCK_PATTERNS[exam];
      setSubject(p.subject);
      setChapter(p.chapter);
      setCount(p.count);
      setDurationMinutes(p.durationMinutes);
    }
  }, [testType, exam]);

  const ratioTotal = Number(easy) + Number(medium) + Number(hard);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setError('');
    setGenerating(true);
    setProgressInfo({ step: 0, totalSteps: 1, message: 'Preparing AI generation batches...' });

    try {
      const token = getStoredToken();
      const response = await fetch(`${API_BASE_URL}/admin/ai/generate-test`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          title,
          exam,
          testType,
          paperVariant,
          subject,
          chapter,
          count: Number(count),
          durationMinutes: Number(durationMinutes),
          difficultyRatio: {
            easy: Number(easy),
            medium: Number(medium),
            hard: Number(hard),
          },
          topicNotes,
          stream: true,
        }),
      });

      if (!response.ok || !response.body) {
        const errPayload = await response.json().catch(() => ({}));
        throw new Error(errPayload.message || 'Failed to generate test with AI');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let createdTest = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.trim()) continue;
          const evt = JSON.parse(line);
          if (evt.type === 'progress') {
            setProgressInfo({
              step: evt.step,
              totalSteps: evt.totalSteps,
              message: evt.message,
            });
          } else if (evt.type === 'error') {
            throw new Error(evt.message || 'AI generation failed');
          } else if (evt.type === 'done') {
            createdTest = evt.test;
          }
        }
      }

      if (!createdTest?._id) {
        throw new Error('Test generation finished without returning a test ID');
      }

      navigate(`/admin/tests/${createdTest._id}/review`);
    } catch (err) {
      setError(err.message || 'Failed to generate test with AI');
      setProgressInfo(null);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <DashboardLayout
      title="AI Test Generator"
      subtitle="Generate NTA-pattern Full Mock, Part, or Chapter tests with Gemini"
      navItems={ADMIN_NAV_ITEMS}
    >
      <div className="mx-auto max-w-3xl">
        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form
          onSubmit={handleGenerate}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
        >
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Test Blueprint</h2>
              <p className="text-xs text-slate-500">
                Select Full Mock Test for auto-filled exam patterns, or customize Part/Chapter tests.
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Test Title (optional)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Spectrum JEE Main Full Mock #1 or Spectrum NEET UG Grand Test #1"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Exam</label>
              <select
                value={exam}
                onChange={(e) => setExam(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-cyan-500 focus:bg-white"
              >
                {EXAMS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Test Type</label>
              <select
                value={testType}
                onChange={(e) => setTestType(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-cyan-500 focus:bg-white"
              >
                {TEST_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Full Mock Pattern Summary Badge */}
          {isFullMock && pattern && (
            <div className="rounded-xl border border-cyan-200 bg-cyan-50/70 p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-xs text-cyan-950">
                <Info className="h-4 w-4 shrink-0 text-cyan-700 mt-0.5" />
                <div>
                  <span className="font-bold uppercase tracking-wider text-cyan-800 block">
                    Official {exam.replace('_', ' ')} Pattern Auto-Applied
                  </span>
                  <span className="mt-0.5 block font-medium">{pattern.badge}</span>
                </div>
              </div>

              {exam === 'JEE_ADVANCED' && (
                <div className="flex items-center gap-3 pt-1">
                  <span className="text-xs font-semibold text-cyan-900">Paper Variant:</span>
                  {['Paper 1', 'Paper 2'].map((pv) => (
                    <button
                      key={pv}
                      type="button"
                      onClick={() => setPaperVariant(pv)}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                        paperVariant === pv
                          ? 'bg-cyan-700 text-white'
                          : 'bg-white text-cyan-800 border border-cyan-200'
                      }`}
                    >
                      {pv}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Subject(s)</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                readOnly={isFullMock}
                placeholder="Physics, Chemistry, Mathematics"
                className={`w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-cyan-500 ${
                  isFullMock ? 'bg-slate-100 text-slate-600' : 'bg-slate-50 focus:bg-white'
                }`}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Chapter(s)</label>
              <input
                type="text"
                required
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                readOnly={isFullMock}
                placeholder="e.g., Electrostatics & Gauss Law"
                className={`w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-cyan-500 ${
                  isFullMock ? 'bg-slate-100 text-slate-600' : 'bg-slate-50 focus:bg-white'
                }`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Total Questions (1–180)
              </label>
              <input
                type="number"
                min={1}
                max={180}
                required
                value={count}
                onChange={(e) => setCount(e.target.value)}
                readOnly={isFullMock}
                className={`w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-cyan-500 ${
                  isFullMock ? 'bg-slate-100 text-slate-600' : 'bg-slate-50 focus:bg-white'
                }`}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Duration (Minutes)
              </label>
              <input
                type="number"
                min={5}
                max={240}
                required
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                readOnly={isFullMock}
                className={`w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-cyan-500 ${
                  isFullMock ? 'bg-slate-100 text-slate-600' : 'bg-slate-50 focus:bg-white'
                }`}
              />
            </div>
          </div>

          {/* Difficulty Ratio Sliders */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                <Sliders className="h-4 w-4 text-cyan-600" />
                Difficulty Ratio
              </span>
              <span
                className={`text-xs font-semibold ${
                  ratioTotal === 100 ? 'text-emerald-600' : 'text-amber-600'
                }`}
              >
                Sum: {ratioTotal}% {ratioTotal !== 100 ? '(aim for 100%)' : ''}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-600 mb-1">
                  <span>Easy</span>
                  <span>{easy}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={easy}
                  onChange={(e) => setEasy(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-slate-600 mb-1">
                  <span>Medium</span>
                  <span>{medium}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={medium}
                  onChange={(e) => setMedium(Number(e.target.value))}
                  className="w-full accent-cyan-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-slate-600 mb-1">
                  <span>Hard</span>
                  <span>{hard}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={hard}
                  onChange={(e) => setHard(Number(e.target.value))}
                  className="w-full accent-rose-600"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Topic Focus / Custom Prompt (optional)
            </label>
            <textarea
              rows={3}
              value={topicNotes}
              onChange={(e) => setTopicNotes(e.target.value)}
              placeholder="e.g., Emphasize NCERT-aligned conceptual questions and multi-concept numericals."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20"
            />
          </div>

          {/* Live Batch Progress Bar */}
          {generating && progressInfo && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-blue-900">
                <span>{progressInfo.message}</span>
                <span>
                  {progressInfo.totalSteps > 0
                    ? `${Math.round((progressInfo.step / progressInfo.totalSteps) * 100)}%`
                    : ''}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-blue-200">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 transition-all duration-300"
                  style={{
                    width: `${
                      progressInfo.totalSteps > 0
                        ? Math.max(8, Math.round((progressInfo.step / progressInfo.totalSteps) * 100))
                        : 15
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={generating}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/25 transition hover:from-blue-700 hover:to-cyan-700 disabled:opacity-60"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {progressInfo?.message || 'Generating Test with Gemini AI...'}
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Generate Test with AI
              </>
            )}
          </button>
        </form>
      </div>
    </DashboardLayout>
  );
}
