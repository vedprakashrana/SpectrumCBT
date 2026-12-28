import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  FileText,
  Bot,
  Sparkles,
  BookmarkCheck,
  Send,
  Bookmark,
  Trash2,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import MathText from '../components/MathText';
import { STUDENT_NAV_ITEMS } from '../constants/studentNav';
import { apiRequest } from '../services/api';

const TABS = [
  { id: 'practice', label: 'Practice & PYQ', icon: BookOpen },
  { id: 'notes', label: 'AI Formula Notes', icon: FileText },
  { id: 'doubt', label: '24×7 AI Doubt Chat', icon: Bot },
  { id: 'custom', label: 'Custom Test Builder', icon: Sparkles },
  { id: 'mistakes', label: 'Mistake Notebook', icon: BookmarkCheck },
];

export default function StudentStudyHub() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('practice');
  const [error, setError] = useState('');

  // Practice tab
  const [pExam, setPExam] = useState('');
  const [pSubject, setPSubject] = useState('');
  const [pDifficulty, setPDifficulty] = useState('');
  const [practiceQs, setPracticeQs] = useState([]);
  const [revealedIds, setRevealedIds] = useState({});
  const [loadingPractice, setLoadingPractice] = useState(false);

  // Notes tab
  const [nExam, setNExam] = useState('JEE_MAIN');
  const [nSubject, setNSubject] = useState('Physics');
  const [nChapter, setNChapter] = useState('Electrostatics');
  const [notesData, setNotesData] = useState(null);
  const [loadingNotes, setLoadingNotes] = useState(false);

  // Doubt chat tab
  const [chatHistory, setChatHistory] = useState([
    {
      role: 'model',
      text: 'Hi! I am your 24×7 Spectrum CBT Doubt Solver for Spectrum Career Institute, Giridih. Ask any Physics, Chemistry, Maths, or Biology question!',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // Custom test tab
  const [cExam, setCExam] = useState('JEE_MAIN');
  const [cSubject, setCSubject] = useState('Physics');
  const [cChapter, setCChapter] = useState('Current Electricity');
  const [cCount, setCCount] = useState(5);
  const [cDuration, setCDuration] = useState(20);
  const [creatingCustom, setCreatingCustom] = useState(false);

  // Mistakes tab
  const [mistakes, setMistakes] = useState([]);
  const [loadingMistakes, setLoadingMistakes] = useState(false);
  const [noteEdits, setNoteEdits] = useState({});

  const loadPractice = async () => {
    setLoadingPractice(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (pExam) params.set('exam', pExam);
      if (pSubject.trim()) params.set('subject', pSubject.trim());
      if (pDifficulty) params.set('difficulty', pDifficulty);
      const data = await apiRequest(`/student/practice-questions?${params.toString()}`);
      setPracticeQs(data.questions || []);
    } catch (err) {
      setError(err.message || 'Failed to load practice questions');
    } finally {
      setLoadingPractice(false);
    }
  };

  const loadMistakes = async () => {
    setLoadingMistakes(true);
    setError('');
    try {
      const data = await apiRequest('/student/mistakes');
      setMistakes(data.mistakes || []);
      const edits = {};
      for (const m of data.mistakes || []) {
        edits[m._id] = m.notes || '';
      }
      setNoteEdits(edits);
    } catch (err) {
      setError(err.message || 'Failed to load mistake notebook');
    } finally {
      setLoadingMistakes(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'practice') loadPractice();
    if (activeTab === 'mistakes') loadMistakes();
  }, [activeTab]);

  const handleBookmarkPractice = async (questionId) => {
    try {
      await apiRequest('/student/mistakes', {
        method: 'POST',
        body: JSON.stringify({ questionId, isBookmarked: true }),
      });
      setError('');
    } catch (err) {
      setError(err.message || 'Could not bookmark question');
    }
  };

  const handleGenerateNotes = async (e) => {
    e.preventDefault();
    setLoadingNotes(true);
    setError('');
    try {
      const data = await apiRequest('/student/ai/notes', {
        method: 'POST',
        body: JSON.stringify({ exam: nExam, subject: nSubject, chapter: nChapter }),
      });
      setNotesData(data.notes);
    } catch (err) {
      setError(err.message || 'Failed to generate revision notes');
    } finally {
      setLoadingNotes(false);
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;
    const msg = chatInput.trim();
    const next = [...chatHistory, { role: 'user', text: msg }];
    setChatHistory(next);
    setChatInput('');
    setChatLoading(true);
    try {
      const data = await apiRequest('/student/ai/doubt', {
        method: 'POST',
        body: JSON.stringify({ message: msg, history: chatHistory }),
      });
      setChatHistory([...next, { role: 'model', text: data.reply }]);
    } catch (err) {
      setChatHistory([...next, { role: 'model', text: err.message || 'AI Tutor unavailable' }]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleCreateCustomTest = async (e) => {
    e.preventDefault();
    setCreatingCustom(true);
    setError('');
    try {
      const data = await apiRequest('/student/ai/custom-test', {
        method: 'POST',
        body: JSON.stringify({
          exam: cExam,
          subject: cSubject,
          chapter: cChapter,
          count: Number(cCount),
          durationMinutes: Number(cDuration),
        }),
      });
      navigate(`/exam/${data.test._id}`);
    } catch (err) {
      setError(err.message || 'Failed to generate custom test');
    } finally {
      setCreatingCustom(false);
    }
  };

  const handleSaveMistakeNote = async (id) => {
    try {
      const data = await apiRequest(`/student/mistakes/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ notes: noteEdits[id] || '' }),
      });
      setMistakes((prev) => prev.map((m) => (m._id === id ? data.mistake : m)));
    } catch (err) {
      setError(err.message || 'Failed to save note');
    }
  };

  const handleToggleBookmark = async (m) => {
    try {
      const data = await apiRequest(`/student/mistakes/${m._id}`, {
        method: 'PUT',
        body: JSON.stringify({ isBookmarked: !m.isBookmarked }),
      });
      setMistakes((prev) => prev.map((item) => (item._id === m._id ? data.mistake : item)));
    } catch (err) {
      setError(err.message || 'Failed to update bookmark');
    }
  };

  const handleDeleteMistake = async (id) => {
    try {
      await apiRequest(`/student/mistakes/${id}`, { method: 'DELETE' });
      setMistakes((prev) => prev.filter((m) => m._id !== id));
    } catch (err) {
      setError(err.message || 'Failed to remove item');
    }
  };

  return (
    <DashboardLayout
      title="Smart Study Hub"
      subtitle="Practice questions, AI formula sheets, 24×7 doubt solver, and mistake notebook"
      navItems={STUDENT_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                active
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 1. Practice Mode */}
      {activeTab === 'practice' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <select
              value={pExam}
              onChange={(e) => setPExam(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
            >
              <option value="">All Exams</option>
              <option value="JEE_MAIN">JEE Main</option>
              <option value="JEE_ADVANCED">JEE Advanced</option>
              <option value="NEET">NEET</option>
            </select>
            <input
              type="text"
              value={pSubject}
              onChange={(e) => setPSubject(e.target.value)}
              placeholder="Subject (e.g. Physics)"
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
            />
            <select
              value={pDifficulty}
              onChange={(e) => setPDifficulty(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
            >
              <option value="">All Difficulties</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <button
              type="button"
              onClick={loadPractice}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Filter
            </button>
          </div>

          {loadingPractice ? (
            <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">
              Loading practice questions...
            </div>
          ) : (
            practiceQs.map((q, idx) => (
              <div key={q._id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-700">
                    Q{idx + 1} • {q.subject} ({q.chapter}) • {q.difficulty}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleBookmarkPractice(q._id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Bookmark className="h-3.5 w-3.5 text-cyan-600" />
                    Save to Notebook
                  </button>
                </div>
                <div className="text-sm text-slate-900 mb-3">
                  <MathText text={q.questionText} />
                </div>
                {q.options?.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 mb-3">
                    {q.options.map((opt, i) => (
                      <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                        <strong className="mr-1.5">{String.fromCharCode(65 + i)}.</strong>
                        <MathText text={opt} />
                      </div>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setRevealedIds((p) => ({ ...p, [q._id]: !p[q._id] }))}
                  className="text-xs font-semibold text-cyan-700 hover:underline"
                >
                  {revealedIds[q._id] ? 'Hide Solution' : 'Reveal Answer & Solution'}
                </button>
                {revealedIds[q._id] && (
                  <div className="mt-3 rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5 text-xs text-slate-800">
                    <p className="font-bold text-emerald-800">
                      Answer: {Array.isArray(q.correctAnswer) ? q.correctAnswer.join(', ') : q.correctAnswer}
                    </p>
                    {q.solution && (
                      <div className="mt-1.5">
                        <MathText text={q.solution} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* 2. AI Formula Notes */}
      {activeTab === 'notes' && (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateNotes}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-4"
          >
            <select
              value={nExam}
              onChange={(e) => setNExam(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
            >
              <option value="JEE_MAIN">JEE Main</option>
              <option value="JEE_ADVANCED">JEE Advanced</option>
              <option value="NEET">NEET</option>
            </select>
            <input
              type="text"
              required
              value={nSubject}
              onChange={(e) => setNSubject(e.target.value)}
              placeholder="Subject"
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={nChapter}
              onChange={(e) => setNChapter(e.target.value)}
              placeholder="Chapter"
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={loadingNotes}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {loadingNotes ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Generate Notes
            </button>
          </form>

          {notesData && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{notesData.title}</h2>
                <p className="mt-1 text-sm text-slate-600">
                  <MathText text={notesData.overview} />
                </p>
              </div>

              <div>
                <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-cyan-700">
                  Essential Formulas
                </h3>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {notesData.keyFormulas?.map((f, idx) => (
                    <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <p className="text-xs font-bold text-slate-800">{f.name}</p>
                      <div className="my-2 text-sm text-blue-900">
                        <MathText text={f.formula} />
                      </div>
                      <p className="text-xs text-slate-600">
                        <MathText text={f.note} />
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-rose-700">
                  Common Traps to Avoid
                </h3>
                <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                  {notesData.commonMistakes?.map((m, idx) => (
                    <li key={idx}>
                      <MathText text={m} />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. 24x7 AI Doubt Chat */}
      {activeTab === 'doubt' && (
        <div className="flex h-[65vh] flex-col rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex-1 space-y-3 overflow-y-auto p-5">
            {chatHistory.map((m, i) => (
              <div
                key={i}
                className={`max-w-2xl rounded-2xl px-4 py-3 text-sm ${
                  m.role === 'user'
                    ? 'ml-auto bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-800'
                }`}
              >
                <MathText text={m.text} />
              </div>
            ))}
            {chatLoading && <p className="text-xs text-slate-400">AI Tutor is typing...</p>}
          </div>
          <form onSubmit={handleSendChat} className="flex gap-2 border-t border-slate-200 p-4">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask any Physics, Chemistry, Maths, or Biology doubt..."
              className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              disabled={chatLoading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              Send
            </button>
          </form>
        </div>
      )}

      {/* 4. Custom Self-Test Builder */}
      {activeTab === 'custom' && (
        <form
          onSubmit={handleCreateCustomTest}
          className="mx-auto max-w-xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <h2 className="text-lg font-bold text-slate-900">Build a Timed Mini-Test</h2>
          <p className="text-xs text-slate-500">
            AI generates fresh questions on your chosen chapter and launches the NTA CBT engine immediately.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Exam</label>
              <select
                value={cExam}
                onChange={(e) => setCExam(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
              >
                <option value="JEE_MAIN">JEE Main</option>
                <option value="JEE_ADVANCED">JEE Advanced</option>
                <option value="NEET">NEET</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Subject</label>
              <input
                type="text"
                required
                value={cSubject}
                onChange={(e) => setCSubject(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Chapter / Weak Topic</label>
            <input
              type="text"
              required
              value={cChapter}
              onChange={(e) => setCChapter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Questions (1–15)</label>
              <input
                type="number"
                min={1}
                max={15}
                value={cCount}
                onChange={(e) => setCCount(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Duration (mins)</label>
              <input
                type="number"
                min={5}
                max={120}
                value={cDuration}
                onChange={(e) => setCDuration(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={creatingCustom}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {creatingCustom ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            {creatingCustom ? 'Generating & Launching...' : 'Generate & Start Mini-Test'}
          </button>
        </form>
      )}

      {/* 5. Mistake Notebook */}
      {activeTab === 'mistakes' && (
        <div className="space-y-4">
          {loadingMistakes ? (
            <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">
              Loading mistake notebook...
            </div>
          ) : mistakes.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">
              Your Mistake Notebook is empty. Wrong or skipped test questions and bookmarks appear here.
            </div>
          ) : (
            mistakes.map((m) => (
              <div key={m._id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-700">
                    {m.questionId?.subject} • {m.questionId?.chapter}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleBookmark(m)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        m.isBookmarked
                          ? 'border-amber-300 bg-amber-50 text-amber-800'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {m.isBookmarked ? 'Bookmarked' : 'Bookmark'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteMistake(m._id)}
                      className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="text-sm text-slate-900">
                  <MathText text={m.questionId?.questionText} />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={noteEdits[m._id] ?? ''}
                    onChange={(e) => setNoteEdits({ ...noteEdits, [m._id]: e.target.value })}
                    placeholder="Add personal takeaway / mistake reason..."
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveMistakeNote(m._id)}
                    className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white"
                  >
                    Save Note
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
