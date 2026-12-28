import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Plus,
  ImagePlus,
  Trash2,
  Pencil,
  CheckCircle2,
  Save,
  BookOpen,
  Database,
  X,
  Loader2,
  Image as ImageIcon,
  Search,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import MathText from '../components/MathText';
import { ADMIN_NAV_ITEMS } from '../constants/adminNav';
import { apiRequest, getStoredToken } from '../services/api';
import { getExamBadgeClass, getExamLabel } from '../utils/examBadge';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

async function uploadImageFile(file) {
  const formData = new FormData();
  formData.append('image', file);
  const token = getStoredToken();
  const res = await fetch(`${API_BASE_URL}/admin/upload-image`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Image upload failed');
  return data.imageUrl;
}

const INITIAL_QUESTION = {
  subject: 'Physics',
  chapter: '',
  difficulty: 'medium',
  questionType: 'MCQ_SINGLE',
  marks: 4,
  negativeMarks: 1,
  questionText: '',
  questionImageUrl: '',
  options: ['', '', '', ''],
  optionImages: ['', '', '', ''],
  correctAnswer: 'A',
  solution: '',
  solutionImageUrl: '',
};

export default function AdminCreateTest() {
  const { testId: routeTestId } = useParams();
  const navigate = useNavigate();

  // Step 1: Test Details
  const [test, setTest] = useState(null);
  const [title, setTitle] = useState('');
  const [exam, setExam] = useState('NEET');
  const [testType, setTestType] = useState('FULL_MOCK');
  const [year, setYear] = useState('2026');
  const [shift, setShift] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(180);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [showResultImmediately, setShowResultImmediately] = useState(true);
  const [savingTestMeta, setSavingTestMeta] = useState(false);

  // Step 2: Question Entry Form
  const [qForm, setQForm] = useState(INITIAL_QUESTION);
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [savingQuestion, setSavingQuestion] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState('');

  // Question Bank Modal
  const [bankOpen, setBankOpen] = useState(false);
  const [bankSearch, setBankSearch] = useState('');
  const [bankQuestions, setBankQuestions] = useState([]);
  const [loadingBank, setLoadingBank] = useState(false);

  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [publishing, setPublishing] = useState(false);

  // Load existing test if routeTestId is provided
  useEffect(() => {
    if (!routeTestId) return;
    apiRequest(`/admin/tests/${routeTestId}`)
      .then((data) => {
        const t = data.test;
        setTest(t);
        setTitle(t.title || '');
        setExam(t.exam || 'JEE_MAIN');
        setTestType(t.testType || 'FULL_MOCK');
        setYear(t.year ? String(t.year) : '');
        setShift(t.shift || '');
        setDurationMinutes(t.durationMinutes || 180);
        setShowResultImmediately(Boolean(t.showResultImmediately));
      })
      .catch((err) => setError(err.message || 'Failed to load test'));
  }, [routeTestId]);

  const handleSaveTestDetails = async (e) => {
    e.preventDefault();
    setError('');
    setBanner('');
    setSavingTestMeta(true);
    try {
      if (!test) {
        const data = await apiRequest('/admin/tests/manual', {
          method: 'POST',
          body: JSON.stringify({
            title,
            exam,
            testType,
            ...(testType === 'PYQ' && year ? { year: Number(year) } : {}),
            ...(testType === 'PYQ' && shift ? { shift } : {}),
            durationMinutes: Number(durationMinutes),
            startTime: startTime ? new Date(startTime).toISOString() : undefined,
            endTime: endTime ? new Date(endTime).toISOString() : undefined,
            showResultImmediately,
          }),
        });
        setTest(data.test);
        setBanner('Test draft created! Start adding questions below.');
      } else {
        const data = await apiRequest(`/admin/tests/${test._id}`, {
          method: 'PUT',
          body: JSON.stringify({
            title,
            exam,
            testType,
            ...(testType === 'PYQ' && year ? { year: Number(year) } : {}),
            ...(testType === 'PYQ' && shift ? { shift } : {}),
            durationMinutes: Number(durationMinutes),
            startTime: startTime ? new Date(startTime).toISOString() : null,
            endTime: endTime ? new Date(endTime).toISOString() : null,
            showResultImmediately,
          }),
        });
        setTest(data.test);
        setBanner('Test details updated.');
      }
    } catch (err) {
      setError(err.message || 'Failed to save test details');
    } finally {
      setSavingTestMeta(false);
    }
  };

  const handleImageUpload = async (file, targetKey, optionIdx = null) => {
    if (!file) return;
    setUploadingTarget(optionIdx !== null ? `${targetKey}-${optionIdx}` : targetKey);
    setError('');
    try {
      const imageUrl = await uploadImageFile(file);
      if (targetKey === 'question') {
        setQForm((prev) => ({ ...prev, questionImageUrl: imageUrl }));
      } else if (targetKey === 'solution') {
        setQForm((prev) => ({ ...prev, solutionImageUrl: imageUrl }));
      } else if (targetKey === 'option' && optionIdx !== null) {
        setQForm((prev) => {
          const nextImgs = [...(prev.optionImages || ['', '', '', ''])];
          nextImgs[optionIdx] = imageUrl;
          return { ...prev, optionImages: nextImgs };
        });
      }
    } catch (err) {
      setError(err.message || 'Failed to upload image');
    } finally {
      setUploadingTarget('');
    }
  };

  const handlePasteQuestionImage = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          handleImageUpload(file, 'question');
        }
        break;
      }
    }
  };

  const handleSaveQuestion = async (e) => {
    e.preventDefault();
    if (!test?._id) {
      setError('Please save Test Details in Step 1 first.');
      return;
    }
    setError('');
    setBanner('');
    setSavingQuestion(true);

    try {
      let correctAnswer = qForm.correctAnswer;
      let options = qForm.options;
      let optionImages = qForm.optionImages;

      if (qForm.questionType === 'NUMERICAL') {
        options = [];
        optionImages = [];
        correctAnswer = Number(qForm.correctAnswer);
      } else if (qForm.questionType === 'MCQ_MULTI') {
        correctAnswer = Array.isArray(qForm.correctAnswer)
          ? qForm.correctAnswer
          : String(qForm.correctAnswer)
              .split(',')
              .map((s) => s.trim().toUpperCase())
              .filter(Boolean);
      } else {
        correctAnswer = String(qForm.correctAnswer || 'A').trim().toUpperCase();
      }

      const payload = {
        exam,
        subject: qForm.subject,
        chapter: qForm.chapter || 'General',
        difficulty: qForm.difficulty,
        questionType: qForm.questionType,
        marks: Number(qForm.marks),
        negativeMarks: Number(qForm.negativeMarks),
        questionText: qForm.questionText,
        questionImageUrl: qForm.questionImageUrl,
        options,
        optionImages,
        correctAnswer,
        solution: qForm.solution,
        solutionImageUrl: qForm.solutionImageUrl,
      };

      let data;
      if (editingQuestionId) {
        data = await apiRequest(`/admin/tests/${test._id}/questions/${editingQuestionId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setBanner('Question updated in test.');
      } else {
        data = await apiRequest(`/admin/tests/${test._id}/questions`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setBanner(`Question #${data.test.questions.length} saved! Ready for next question.`);
      }

      setTest(data.test);
      setEditingQuestionId(null);
      // Keep Subject, Chapter, Difficulty, Marks, NegativeMarks pre-filled for rapid entry
      setQForm((prev) => ({
        ...INITIAL_QUESTION,
        subject: prev.subject,
        chapter: prev.chapter,
        difficulty: prev.difficulty,
        questionType: prev.questionType,
        marks: prev.marks,
        negativeMarks: prev.negativeMarks,
        correctAnswer: prev.questionType === 'MCQ_MULTI' ? ['A'] : prev.questionType === 'NUMERICAL' ? '' : 'A',
      }));
    } catch (err) {
      setError(err.message || 'Failed to save question');
    } finally {
      setSavingQuestion(false);
    }
  };

  const startEditQuestion = (q) => {
    setEditingQuestionId(q._id);
    setQForm({
      subject: q.subject || 'Physics',
      chapter: q.chapter || '',
      difficulty: q.difficulty || 'medium',
      questionType: q.questionType || 'MCQ_SINGLE',
      marks: q.marks ?? 4,
      negativeMarks: q.negativeMarks ?? 1,
      questionText: q.questionText || '',
      questionImageUrl: q.questionImageUrl || '',
      options: q.options?.length ? [...q.options] : ['', '', '', ''],
      optionImages: q.optionImages?.length ? [...q.optionImages] : ['', '', '', ''],
      correctAnswer:
        q.questionType === 'MCQ_MULTI'
          ? Array.isArray(q.correctAnswer)
            ? q.correctAnswer
            : []
          : String(q.correctAnswer ?? 'A'),
      solution: q.solution || '',
      solutionImageUrl: q.solutionImageUrl || '',
    });
  };

  const handleRemoveQuestion = async (questionId) => {
    if (!test?._id) return;
    try {
      const data = await apiRequest(`/admin/tests/${test._id}/questions/${questionId}`, {
        method: 'DELETE',
      });
      setTest(data.test);
      if (editingQuestionId === questionId) {
        setEditingQuestionId(null);
      }
    } catch (err) {
      setError(err.message || 'Failed to remove question');
    }
  };

  const openBankPicker = async () => {
    setBankOpen(true);
    setLoadingBank(true);
    try {
      const params = new URLSearchParams();
      if (bankSearch.trim()) params.set('search', bankSearch.trim());
      const data = await apiRequest(`/admin/questions?${params.toString()}`);
      setBankQuestions(data.questions || []);
    } catch (err) {
      setError(err.message || 'Failed to load Question Bank');
    } finally {
      setLoadingBank(false);
    }
  };

  const attachFromBank = async (questionId) => {
    if (!test?._id) return;
    try {
      const data = await apiRequest(`/admin/tests/${test._id}/questions`, {
        method: 'POST',
        body: JSON.stringify({ questionId }),
      });
      setTest(data.test);
      setBanner('Question added from Master Question Bank.');
    } catch (err) {
      setError(err.message || 'Failed to attach question');
    }
  };

  const handlePublishOrDraft = async (targetStatus) => {
    if (!test?._id) return;
    setPublishing(true);
    setError('');
    try {
      await apiRequest(`/admin/tests/${test._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title,
          exam,
          testType,
          durationMinutes: Number(durationMinutes),
          status: targetStatus,
          startTime: startTime ? new Date(startTime).toISOString() : undefined,
          endTime: endTime ? new Date(endTime).toISOString() : undefined,
          showResultImmediately,
        }),
      });
      navigate('/admin/tests');
    } catch (err) {
      setError(err.message || 'Failed to update test status');
    } finally {
      setPublishing(false);
    }
  };

  const groupedBySubject = useMemo(() => {
    const groups = {};
    for (const q of test?.questions || []) {
      const subj = q.subject || 'Other';
      if (!groups[subj]) groups[subj] = [];
      groups[subj].push(q);
    }
    return groups;
  }, [test]);

  return (
    <DashboardLayout
      title="Manual Test & Question Builder"
      subtitle="Create custom JEE / NEET papers with diagrams, LaTeX formulas, and Question Bank items"
      navItems={ADMIN_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {banner && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {banner}
        </div>
      )}

      {/* Step 1: Test Details Header Card */}
      <form
        onSubmit={handleSaveTestDetails}
        className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold text-white">
              1
            </span>
            <h2 className="text-base font-bold text-slate-900">Test Details</h2>
            {test && (
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${getExamBadgeClass(test.exam)}`}>
                {getExamLabel(test.exam)} • {test.questions?.length || 0} Qs • {test.totalMarks} Marks
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={savingTestMeta}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f3460] px-4 py-2 text-xs font-semibold text-white hover:bg-[#16457d] disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {savingTestMeta ? 'Saving...' : test ? 'Update Details' : 'Create & Start Adding Questions'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600">Test Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Spectrum NEET Biology Full Mock #1"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-cyan-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Exam</label>
            <select
              value={exam}
              onChange={(e) => setExam(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
            >
              <option value="JEE_MAIN">JEE Main</option>
              <option value="JEE_ADVANCED">JEE Advanced</option>
              <option value="NEET">NEET</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Test Type</label>
            <select
              value={testType}
              onChange={(e) => setTestType(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
            >
              <option value="FULL_MOCK">Full Mock</option>
              <option value="PART_TEST">Part Test</option>
              <option value="CHAPTER_TEST">Chapter Test</option>
              <option value="PYQ">PYQ Paper</option>
            </select>
          </div>
        </div>

        {testType === 'PYQ' && (
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-cyan-200 bg-cyan-50/50 p-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-cyan-900">
                PYQ Year (e.g., 2026, 2025)
              </label>
              <input
                type="number"
                min={2000}
                max={2035}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="2026"
                className="w-full rounded-xl border border-cyan-200 bg-white px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-cyan-900">
                Shift / Date (optional)
              </label>
              <input
                type="text"
                value={shift}
                onChange={(e) => setShift(e.target.value)}
                placeholder="e.g., Shift 1 — Jan 21"
                className="w-full rounded-xl border border-cyan-200 bg-white px-3.5 py-2 text-sm"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Duration (mins)</label>
            <input
              type="number"
              min={5}
              max={240}
              required
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Start Time (optional)</label>
            <input
              type="datetime-local"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">End Time (optional)</label>
            <input
              type="datetime-local"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={showResultImmediately}
                onChange={(e) => setShowResultImmediately(e.target.checked)}
                className="h-4 w-4 rounded accent-cyan-600"
              />
              Show Result Immediately
            </label>
          </div>
        </div>
      </form>

      {/* Step 2 & 3: 2-Panel Workspace */}
      {test && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left/Main: Fast Question Entry Form */}
          <form
            onSubmit={handleSaveQuestion}
            className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-600 text-xs font-bold text-white">
                  2
                </span>
                <h2 className="text-base font-bold text-slate-900">
                  {editingQuestionId ? 'Edit Question' : `Add Question #${(test.questions?.length || 0) + 1}`}
                </h2>
              </div>

              <button
                type="button"
                onClick={openBankPicker}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100"
              >
                <Database className="h-3.5 w-3.5" />
                Add from Question Bank
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Subject</label>
                <select
                  value={qForm.subject}
                  onChange={(e) => setQForm({ ...qForm, subject: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
                >
                  <option value="Physics">Physics</option>
                  <option value="Chemistry">Chemistry</option>
                  <option value="Mathematics">Mathematics</option>
                  <option value="Biology">Biology</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Chapter</label>
                <input
                  type="text"
                  value={qForm.chapter}
                  onChange={(e) => setQForm({ ...qForm, chapter: e.target.value })}
                  placeholder="e.g., Cell Cycle"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Difficulty</label>
                <select
                  value={qForm.difficulty}
                  onChange={(e) => setQForm({ ...qForm, difficulty: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Question Type</label>
                <select
                  value={qForm.questionType}
                  onChange={(e) =>
                    setQForm({
                      ...qForm,
                      questionType: e.target.value,
                      correctAnswer: e.target.value === 'MCQ_MULTI' ? ['A'] : e.target.value === 'NUMERICAL' ? '' : 'A',
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
                >
                  <option value="MCQ_SINGLE">MCQ Single</option>
                  <option value="MCQ_MULTI">MCQ Multi</option>
                  <option value="NUMERICAL">Numerical</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Marks (+)</label>
                <input
                  type="number"
                  value={qForm.marks}
                  onChange={(e) => setQForm({ ...qForm, marks: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Negative (-)</label>
                <input
                  type="number"
                  value={qForm.negativeMarks}
                  onChange={(e) => setQForm({ ...qForm, negativeMarks: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Question Text + Live KaTeX Preview */}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Question Text (KaTeX $...$ supported • Paste screenshot with Ctrl+V below)
              </label>
              <textarea
                rows={3}
                required
                value={qForm.questionText}
                onChange={(e) => setQForm({ ...qForm, questionText: e.target.value })}
                onPaste={handlePasteQuestionImage}
                placeholder="Type question or paste a diagram screenshot (Ctrl+V)..."
                className="w-full rounded-xl border border-slate-300 p-3 text-sm outline-none focus:border-cyan-500"
              />
              {qForm.questionText && (
                <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
                  <span className="font-semibold text-slate-500 mr-2">Preview:</span>
                  <MathText text={qForm.questionText} />
                </div>
              )}
            </div>

            {/* Question Image Dropzone / Paste Box */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) handleImageUpload(file, 'question');
              }}
              onPaste={handlePasteQuestionImage}
              tabIndex={0}
              className="rounded-xl border-2 border-dashed border-cyan-300 bg-cyan-50/40 p-4 text-center outline-none focus:border-blue-500"
            >
              {qForm.questionImageUrl ? (
                <div className="space-y-2">
                  <img
                    src={qForm.questionImageUrl}
                    alt="Question diagram"
                    className="mx-auto max-h-48 rounded-lg border border-slate-200 bg-white object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setQForm({ ...qForm, questionImageUrl: '' })}
                    className="text-xs font-semibold text-red-600 hover:underline"
                  >
                    Remove Question Image
                  </button>
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center gap-1 text-xs text-slate-600">
                  {uploadingTarget === 'question' ? (
                    <Loader2 className="h-5 w-5 animate-spin text-cyan-600" />
                  ) : (
                    <ImagePlus className="h-5 w-5 text-cyan-600" />
                  )}
                  <span className="font-semibold text-slate-800">
                    Click to upload Question Diagram / Circuit / Structure
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Drag &amp; drop or press Ctrl+V to paste screenshot (JPG/PNG/WEBP, max 5 MB)
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => handleImageUpload(e.target.files?.[0], 'question')}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {/* Options A-D with Diagram Attach */}
            {qForm.questionType !== 'NUMERICAL' && (
              <div className="space-y-2.5">
                <label className="block text-xs font-medium text-slate-600">
                  Options A, B, C, D (text + optional diagram image)
                </label>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {[0, 1, 2, 3].map((idx) => {
                    const label = String.fromCharCode(65 + idx);
                    const imgUrl = qForm.optionImages?.[idx] || '';
                    return (
                      <div key={label} className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-white">
                            {label}
                          </span>
                          <input
                            type="text"
                            value={qForm.options[idx] || ''}
                            onChange={(e) => {
                              const next = [...qForm.options];
                              next[idx] = e.target.value;
                              setQForm({ ...qForm, options: next });
                            }}
                            placeholder={`Option ${label} text`}
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <label
                            title={`Attach image for Option ${label}`}
                            className="cursor-pointer rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-cyan-50 hover:text-cyan-700"
                          >
                            {uploadingTarget === `option-${idx}` ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <ImagePlus className="h-3.5 w-3.5" />
                            )}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={(e) => handleImageUpload(e.target.files?.[0], 'option', idx)}
                              className="hidden"
                            />
                          </label>
                        </div>
                        {imgUrl && (
                          <div className="flex items-center gap-2">
                            <img
                              src={imgUrl}
                              alt={`Option ${label}`}
                              className="h-14 rounded border border-slate-200 bg-white object-contain"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const nextImgs = [...qForm.optionImages];
                                nextImgs[idx] = '';
                                setQForm({ ...qForm, optionImages: nextImgs });
                              }}
                              className="text-[11px] font-semibold text-red-600"
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Correct Answer Selector */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600">Correct Answer</label>
              {qForm.questionType === 'NUMERICAL' ? (
                <input
                  type="number"
                  step="any"
                  required
                  value={qForm.correctAnswer}
                  onChange={(e) => setQForm({ ...qForm, correctAnswer: e.target.value })}
                  placeholder="Enter exact numerical answer"
                  className="w-48 rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-bold"
                />
              ) : qForm.questionType === 'MCQ_MULTI' ? (
                <div className="flex flex-wrap gap-3">
                  {['A', 'B', 'C', 'D'].map((opt) => {
                    const arr = Array.isArray(qForm.correctAnswer) ? qForm.correctAnswer : [];
                    const checked = arr.includes(opt);
                    return (
                      <label
                        key={opt}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold ${
                          checked ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked ? arr.filter((x) => x !== opt) : [...arr, opt];
                            setQForm({ ...qForm, correctAnswer: next });
                          }}
                          className="accent-emerald-600"
                        />
                        Option {opt}
                      </label>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap gap-3">
                  {['A', 'B', 'C', 'D'].map((opt) => (
                    <label
                      key={opt}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold ${
                        qForm.correctAnswer === opt
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                          : 'border-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="correctSingle"
                        checked={qForm.correctAnswer === opt}
                        onChange={() => setQForm({ ...qForm, correctAnswer: opt })}
                        className="accent-emerald-600"
                      />
                      Option {opt}
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Solution Text + Optional Solution Image */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600">
                Solution (optional text + optional handwritten/diagram image)
              </label>
              <textarea
                rows={2}
                value={qForm.solution}
                onChange={(e) => setQForm({ ...qForm, solution: e.target.value })}
                placeholder="Step-by-step explanation..."
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                  <ImagePlus className="h-3.5 w-3.5 text-cyan-600" />
                  {uploadingTarget === 'solution' ? 'Uploading...' : 'Attach Solution Image'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => handleImageUpload(e.target.files?.[0], 'solution')}
                    className="hidden"
                  />
                </label>
                {qForm.solutionImageUrl && (
                  <div className="flex items-center gap-2">
                    <img
                      src={qForm.solutionImageUrl}
                      alt="Solution"
                      className="h-12 rounded border border-slate-200 object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => setQForm({ ...qForm, solutionImageUrl: '' })}
                      className="text-xs font-semibold text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              {editingQuestionId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingQuestionId(null);
                    setQForm(INITIAL_QUESTION);
                  }}
                  className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="submit"
                disabled={savingQuestion}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-blue-700 hover:to-cyan-700 disabled:opacity-60"
              >
                {savingQuestion ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                {editingQuestionId ? 'Update Question' : 'Save & Add Next Question'}
              </button>
            </div>
          </form>

          {/* Right: Live Paper Outline Sidebar */}
          <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col gap-4 h-fit sticky top-20">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Paper Outline ({test.questions?.length || 0})
                </h3>
              </div>
              <span className="text-xs font-bold text-blue-700">{test.totalMarks} Marks</span>
            </div>

            {Object.keys(groupedBySubject).length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No questions added yet. Use the form on the left to add questions.
              </p>
            ) : (
              <div className="max-h-[55vh] overflow-y-auto space-y-4 pr-1">
                {Object.entries(groupedBySubject).map(([subj, qs]) => (
                  <div key={subj} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        {subj}
                      </span>
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                        {subj}: {qs.length}
                      </span>
                    </div>

                    {qs.map((q, idx) => {
                      const hasImg = Boolean(
                        q.questionImageUrl ||
                          q.solutionImageUrl ||
                          (q.optionImages || []).some(Boolean)
                      );
                      return (
                        <div
                          key={q._id}
                          className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-slate-900 line-clamp-1">
                              Q{idx + 1}. {q.questionText}
                            </p>
                            <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                              <span>{q.questionType}</span>
                              <span>+{q.marks}/-{q.negativeMarks}</span>
                              {hasImg && <ImageIcon className="h-3 w-3 text-cyan-600" title="Has image" />}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditQuestion(q)}
                              className="rounded p-1 text-slate-500 hover:bg-slate-200"
                              title="Edit"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveQuestion(q._id)}
                              className="rounded p-1 text-red-500 hover:bg-red-50"
                              title="Remove"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                disabled={publishing}
                onClick={() => handlePublishOrDraft('draft')}
                className="rounded-xl border border-slate-300 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={publishing || (test.questions?.length || 0) === 0}
                onClick={() => handlePublishOrDraft('published')}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Publish Live
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Question Bank Picker Modal */}
      {bankOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-base font-bold text-slate-900">Add from Master Question Bank</h3>
              <button
                type="button"
                onClick={() => setBankOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex gap-2 border-b border-slate-100 p-4">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && openBankPicker()}
                  placeholder="Search questions or chapters..."
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm"
                />
              </div>
              <button
                type="button"
                onClick={openBankPicker}
                className="rounded-xl bg-[#0f3460] px-4 py-2 text-xs font-semibold text-white"
              >
                Search
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {loadingBank ? (
                <p className="py-8 text-center text-sm text-slate-500">Loading Question Bank...</p>
              ) : bankQuestions.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">No questions found.</p>
              ) : (
                bankQuestions.map((q) => (
                  <div
                    key={q._id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-bold text-blue-700">
                        {q.subject} • {q.chapter} • {q.difficulty}
                      </span>
                      <div className="mt-1 line-clamp-2 text-slate-800">
                        <MathText text={q.questionText} />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => attachFromBank(q._id)}
                      className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Add
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
