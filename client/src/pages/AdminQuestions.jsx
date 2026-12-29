import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  FileSpreadsheet,
  Layers,
  List,
  ChevronDown,
  ChevronRight,
  CheckSquare,
  Square,
  ArrowRight,
  ImagePlus,
  UploadCloud,
  Calendar,
  CheckCircle2,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import MathText from '../components/MathText';
import ZoomableImage from '../components/ZoomableImage';
import { ADMIN_NAV_ITEMS } from '../constants/adminNav';
import {
  NCERT_CHAPTERS,
  normalizeSubjectKey,
  getAllChaptersForSubject,
} from '../constants/ncertChapters';
import { apiRequest, getStoredToken, API_BASE_URL } from '../services/api';
import { getExamBadgeClass, getExamLabel } from '../utils/examBadge';

const EMPTY_FORM = {
  exam: 'JEE_MAIN',
  subject: 'Physics',
  chapter: 'Units and Measurements',
  conceptTag: '',
  difficulty: 'medium',
  questionType: 'MCQ_SINGLE',
  questionText: '',
  questionImageUrl: '',
  options: ['', '', '', ''],
  optionImages: ['', '', '', ''],
  correctAnswer: 'A',
  solution: '',
  solutionImageUrl: '',
  marks: 4,
  negativeMarks: 1,
};

const CORE_SUBJECTS = ['Physics', 'Chemistry', 'Mathematics', 'Biology'];

function summarizeSelection(selectedMap) {
  const counts = { Physics: 0, Chemistry: 0, Mathematics: 0, Biology: 0, Other: 0 };
  let totalMarks = 0;
  for (const item of Object.values(selectedMap)) {
    totalMarks += Number(item.marks) || 4;
    const s = String(item.subject || '').trim().toLowerCase();
    if (s.includes('phys')) counts.Physics += 1;
    else if (s.includes('chem')) counts.Chemistry += 1;
    else if (s.includes('math')) counts.Mathematics += 1;
    else if (s.includes('bio') || s.includes('botany') || s.includes('zoology')) counts.Biology += 1;
    else counts.Other += 1;
  }
  return { counts, totalMarks };
}

export default function AdminQuestions() {
  const navigate = useNavigate();

  const [questions, setQuestions] = useState([]);
  const [totalMatching, setTotalMatching] = useState(0);
  const [subjectCounts, setSubjectCounts] = useState([]);
  const [chapterCounts, setChapterCounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successBanner, setSuccessBanner] = useState(null);

  // Filters
  const [examFilter, setExamFilter] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [chapterFilter, setChapterFilter] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('grouped'); // 'grouped' | 'list'
  const [collapsedGroups, setCollapsedGroups] = useState({});

  // Multi-select across filters: { [questionId]: { _id, subject, marks } }
  const [selectedMap, setSelectedMap] = useState({});

  // Add / Edit Question Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState('');

  // Create Test from Selected Modal
  const [createTestOpen, setCreateTestOpen] = useState(false);
  const [cleanupModalOpen, setCleanupModalOpen] = useState(false);
  const [cleaningUp, setCleaningUp] = useState(false);
  const [reclassifying, setReclassifying] = useState(false);
  const [cleanupBanner, setCleanupBanner] = useState('');
  const [testForm, setTestForm] = useState({
    title: '',
    exam: 'JEE_MAIN',
    testType: 'PART_TEST',
    year: 2026,
    shift: '',
    durationMinutes: 180,
    scheduleMode: 'always', // 'always' | 'scheduled'
    startTime: '',
    endTime: '',
    showResultImmediately: true,
  });
  const [creatingTest, setCreatingTest] = useState(false);

  const fetchQuestions = async (searchOverride = null) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (examFilter) params.set('exam', examFilter);
      if (subjectFilter) params.set('subject', subjectFilter);
      if (chapterFilter) params.set('chapter', chapterFilter);
      if (difficultyFilter) params.set('difficulty', difficultyFilter);
      if (typeFilter) params.set('questionType', typeFilter);
      const qVal = searchOverride !== null ? searchOverride : search;
      if (qVal.trim()) params.set('search', qVal.trim());

      const data = await apiRequest(`/admin/questions?${params.toString()}`);
      setQuestions(data.questions || []);
      setTotalMatching(data.totalMatching ?? (data.questions || []).length);
      setSubjectCounts(data.subjectCounts || []);
      setChapterCounts(data.chapterCounts || []);
    } catch (err) {
      setError(err.message || 'Failed to load questions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuestions();
  }, [examFilter, subjectFilter, chapterFilter, difficultyFilter, typeFilter]);

  const subjectTabs = useMemo(() => {
    const countMap = new Map(subjectCounts.map((s) => [s.subject.toLowerCase(), s]));
    const ordered = [];
    for (const core of CORE_SUBJECTS) {
      const match = countMap.get(core.toLowerCase());
      ordered.push({ subject: core, count: match ? match.count : 0 });
      if (match) countMap.delete(core.toLowerCase());
    }
    for (const extra of countMap.values()) {
      ordered.push(extra);
    }
    const totalAll = subjectCounts.reduce((sum, s) => sum + s.count, 0);
    return { ordered, totalAll };
  }, [subjectCounts]);

  const groupedBySubjectChapter = useMemo(() => {
    const subjMap = new Map();
    for (const q of questions) {
      const subj = q.subject || 'General';
      const chap = q.chapter || 'General';
      if (!subjMap.has(subj)) subjMap.set(subj, new Map());
      const chapMap = subjMap.get(subj);
      if (!chapMap.has(chap)) chapMap.set(chap, []);
      chapMap.get(chap).push(q);
    }
    return Array.from(subjMap.entries()).map(([subject, chapMap]) => ({
      subject,
      total: Array.from(chapMap.values()).reduce((sum, arr) => sum + arr.length, 0),
      chapters: Array.from(chapMap.entries()).map(([chapter, items]) => ({
        chapter,
        items,
      })),
    }));
  }, [questions]);

  const selectedCount = Object.keys(selectedMap).length;
  const { counts: selectedSummary, totalMarks: selectedTotalMarks } = useMemo(
    () => summarizeSelection(selectedMap),
    [selectedMap]
  );

  const toggleSelectQuestion = (q) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[q._id]) {
        delete next[q._id];
      } else {
        next[q._id] = { _id: q._id, subject: q.subject, marks: q.marks ?? 4 };
      }
      return next;
    });
  };

  const toggleSelectMany = (items) => {
    if (!items.length) return;
    const allSelected = items.every((q) => Boolean(selectedMap[q._id]));
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (allSelected) {
        items.forEach((q) => {
          delete next[q._id];
        });
      } else {
        items.forEach((q) => {
          next[q._id] = { _id: q._id, subject: q.subject, marks: q.marks ?? 4 };
        });
      }
      return next;
    });
  };

  const allFilteredSelected =
    questions.length > 0 && questions.every((q) => Boolean(selectedMap[q._id]));

  const toggleCollapse = (key) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const uploadSingleImage = async (file, targetKey) => {
    if (!file) return;
    setUploadingTarget(targetKey);
    setError('');
    try {
      const fd = new FormData();
      fd.append('image', file);
      const token = getStoredToken();
      const res = await fetch(`${API_BASE_URL}/admin/upload-image`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Image upload failed');

      if (targetKey === 'question') {
        setForm((prev) => ({ ...prev, questionImageUrl: data.imageUrl }));
      } else if (targetKey === 'solution') {
        setForm((prev) => ({ ...prev, solutionImageUrl: data.imageUrl }));
      } else if (targetKey.startsWith('option-')) {
        const idx = Number(targetKey.split('-')[1]);
        setForm((prev) => {
          const nextImgs = [...(prev.optionImages || ['', '', '', ''])];
          nextImgs[idx] = data.imageUrl;
          return { ...prev, optionImages: nextImgs };
        });
      }
    } catch (err) {
      setError(err.message || 'Failed to upload image');
    } finally {
      setUploadingTarget('');
    }
  };

  const handlePasteImage = (e, targetKey) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (file) uploadSingleImage(file, targetKey);
        break;
      }
    }
  };

  const openCreateModal = () => {
    setEditingId(null);
    const subj = normalizeSubjectKey(subjectFilter || 'Physics');
    const validChaps = getAllChaptersForSubject(subj);
    setForm({
      ...EMPTY_FORM,
      exam: examFilter || 'JEE_MAIN',
      subject: subj,
      chapter: chapterFilter && validChaps.includes(chapterFilter) ? chapterFilter : validChaps[0],
    });
    setModalOpen(true);
  };

  const openEditModal = (q) => {
    setEditingId(q._id);
    setForm({
      exam: q.exam,
      subject: q.subject,
      chapter: q.chapter,
      conceptTag: q.conceptTag || '',
      difficulty: q.difficulty,
      questionType: q.questionType,
      questionText: q.questionText,
      questionImageUrl: q.questionImageUrl || '',
      options: q.options?.length ? [...q.options] : ['', '', '', ''],
      optionImages: Array.isArray(q.optionImages)
        ? [0, 1, 2, 3].map((i) => q.optionImages[i] || '')
        : ['', '', '', ''],
      correctAnswer: Array.isArray(q.correctAnswer)
        ? q.correctAnswer.join(',')
        : String(q.correctAnswer ?? ''),
      solution: q.solution || '',
      solutionImageUrl: q.solutionImageUrl || '',
      marks: q.marks ?? 4,
      negativeMarks: q.negativeMarks ?? 1,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      let correctAnswer = form.correctAnswer;
      let options = form.options;
      let optionImages = form.optionImages;

      if (form.questionType === 'NUMERICAL') {
        options = [];
        optionImages = [];
        correctAnswer = Number(form.correctAnswer);
      } else if (form.questionType === 'MCQ_MULTI' || form.questionType === 'MultiCorrect') {
        correctAnswer = String(form.correctAnswer)
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean);
      } else {
        correctAnswer = String(form.correctAnswer).trim().toUpperCase();
      }

      const payload = {
        ...form,
        options,
        optionImages,
        correctAnswer,
        marks: Number(form.marks),
        negativeMarks: Number(form.negativeMarks),
      };

      if (editingId) {
        await apiRequest(`/admin/questions/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/admin/questions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      setModalOpen(false);
      await fetchQuestions();
    } catch (err) {
      setError(err.message || 'Failed to save question');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this question from the master bank?')) return;
    try {
      await apiRequest(`/admin/questions/${id}`, { method: 'DELETE' });
      setQuestions((prev) => prev.filter((q) => q._id !== id));
      setSelectedMap((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch (err) {
      setError(err.message || 'Failed to delete question');
    }
  };

  const handleCleanupToLive = async () => {
    setCleaningUp(true);
    setError('');
    setCleanupBanner('');
    try {
      const res = await apiRequest('/admin/questions/cleanup-to-live', { method: 'POST' });
      setCleanupModalOpen(false);
      setSelectedMap({});
      setCleanupBanner(
        `Cleanup complete: Kept ${res.keptCount} questions from "${res.liveTestTitle}", deleted ${res.deletedCount} old/unused questions.`
      );
      await fetchQuestions();
    } catch (err) {
      setError(err.message || 'Failed to clean up Question Bank');
    } finally {
      setCleaningUp(false);
    }
  };

  const handleReclassifyChapters = async () => {
    setReclassifying(true);
    setError('');
    setCleanupBanner('');
    try {
      const res = await apiRequest('/admin/questions/reclassify-chapters', { method: 'POST' });
      setCleanupBanner(
        `Re-classified ${res.updatedCount} of ${res.totalQuestions} questions into standard NCERT chapters.`
      );
      await fetchQuestions();
    } catch (err) {
      setError(err.message || 'Failed to re-classify chapters');
    } finally {
      setReclassifying(false);
    }
  };

  const openCreateTestModal = () => {
    const defaultExam =
      examFilter ||
      (selectedSummary.Biology > 0 && selectedSummary.Mathematics === 0 ? 'NEET' : 'JEE_MAIN');
    setTestForm((prev) => ({
      ...prev,
      title:
        prev.title ||
        `Spectrum ${defaultExam === 'NEET' ? 'NEET' : defaultExam === 'JEE_ADVANCED' ? 'JEE Advanced' : 'JEE Main'} Custom Test`,
      exam: defaultExam,
    }));
    setCreateTestOpen(true);
  };

  const handleCreateTestFromBank = async (publishStatus) => {
    if (!testForm.title.trim()) {
      setError('Please enter a Test Title');
      return;
    }
    setCreatingTest(true);
    setError('');
    try {
      const res = await apiRequest('/admin/tests/from-bank', {
        method: 'POST',
        body: JSON.stringify({
          title: testForm.title.trim(),
          exam: testForm.exam,
          testType: testForm.testType,
          ...(testForm.testType === 'PYQ' && testForm.year ? { year: Number(testForm.year) } : {}),
          ...(testForm.testType === 'PYQ' && testForm.shift ? { shift: testForm.shift } : {}),
          durationMinutes: Number(testForm.durationMinutes) || 180,
          ...(testForm.scheduleMode === 'scheduled' && testForm.startTime
            ? { startTime: new Date(testForm.startTime).toISOString() }
            : {}),
          ...(testForm.scheduleMode === 'scheduled' && testForm.endTime
            ? { endTime: new Date(testForm.endTime).toISOString() }
            : {}),
          showResultImmediately: testForm.showResultImmediately,
          status: publishStatus,
          questionIds: Object.keys(selectedMap),
        }),
      });

      setCreateTestOpen(false);
      setSelectedMap({});
      setSuccessBanner({
        testId: res.testId,
        title: res.test?.title || testForm.title,
        status: publishStatus,
        count: res.test?.questions?.length || selectedCount,
      });
    } catch (err) {
      setError(err.message || 'Failed to create test from selected questions');
    } finally {
      setCreatingTest(false);
    }
  };

  const renderQuestionCard = (q) => {
    const isSelected = Boolean(selectedMap[q._id]);
    return (
      <div
        key={q._id}
        className={`rounded-2xl border bg-white p-4 sm:p-5 shadow-xs transition ${
          isSelected
            ? 'border-blue-500 ring-1 ring-blue-500 bg-blue-50/20'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => toggleSelectQuestion(q)}
              className={`flex h-6 w-6 items-center justify-center rounded-md border transition ${
                isSelected
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-300 bg-white text-transparent hover:border-blue-400'
              }`}
              aria-label="Select question"
            >
              <CheckSquare className="h-4 w-4" />
            </button>

            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${getExamBadgeClass(q.exam)}`}
            >
              {getExamLabel(q.exam)}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
              {q.subject}
            </span>
            <span className="rounded-full bg-cyan-50 px-2.5 py-0.5 text-xs font-medium text-cyan-800">
              {q.chapter}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                q.difficulty === 'hard'
                  ? 'bg-red-50 text-red-700'
                  : q.difficulty === 'easy'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-700'
              }`}
            >
              {q.difficulty}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
              {q.questionType}
            </span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
              +{q.marks ?? 4} / {(q.negativeMarks ?? 1) > 0 ? `-${q.negativeMarks ?? 1}` : '0'}
            </span>
            {(q.isPYQ || q.category === 'PYQ') && (
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
                PYQ{q.source ? ` • ${q.source}` : ''}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openEditModal(q)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-600"
              title="Edit question"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleDelete(q._id)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-red-50 hover:text-red-600"
              title="Delete question"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="text-sm text-slate-900 mb-3 space-y-2 overflow-x-auto">
          <MathText text={q.questionText} />
          {q.questionImageUrl && (
            <ZoomableImage
              src={q.questionImageUrl}
              alt="Question diagram"
              className="max-h-48"
            />
          )}
        </div>

        {q.options?.length > 0 && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 mb-3">
            {q.options.map((opt, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-700 space-y-1.5"
              >
                <div>
                  <strong className="mr-1.5 text-slate-900">
                    {String.fromCharCode(65 + idx)}.
                  </strong>
                  <MathText text={opt} />
                </div>
                {q.optionImages?.[idx] && (
                  <ZoomableImage
                    src={q.optionImages[idx]}
                    alt={`Option ${String.fromCharCode(65 + idx)}`}
                    className="max-h-24"
                  />
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
          <span>
            Answer:{' '}
            <strong className="text-emerald-700">
              {Array.isArray(q.correctAnswer) ? q.correctAnswer.join(', ') : q.correctAnswer}
            </strong>
          </span>
          {q.solutionImageUrl && (
            <span className="inline-flex items-center gap-1 text-blue-600 font-medium">
              <ImagePlus className="h-3.5 w-3.5" />
              Solution diagram attached
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <DashboardLayout
      title="Master Question Bank"
      subtitle="Browse Subject-wise & Chapter-wise questions and build tests directly"
      navItems={ADMIN_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {cleanupBanner && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span>{cleanupBanner}</span>
          <button
            type="button"
            onClick={() => setCleanupBanner('')}
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {successBanner && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-sm text-emerald-900">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            <span>
              Created <strong>{successBanner.title}</strong> ({successBanner.count} questions) — Status:{' '}
              <strong className="uppercase">{successBanner.status}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to={`/admin/tests/${successBanner.testId}/review`}
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Review / Edit Paper
            </Link>
            <Link
              to="/admin/tests"
              className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              Test Manager
            </Link>
          </div>
        </div>
      )}

      {/* Top Organization & Filter Bar */}
      <div className="mb-6 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
        {/* Row 1: Exam Pills + Primary Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: '', label: 'All Exams' },
              { key: 'JEE_MAIN', label: 'JEE Main' },
              { key: 'JEE_ADVANCED', label: 'JEE Advanced' },
              { key: 'NEET', label: 'NEET' },
            ].map((pill) => (
              <button
                key={pill.key || 'all-exams'}
                type="button"
                onClick={() => {
                  setExamFilter(pill.key);
                  setChapterFilter('');
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  examFilter === pill.key
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grouped')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'grouped'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Grouped
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'list'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                List
              </button>
            </div>

            <button
              type="button"
              disabled={reclassifying}
              onClick={handleReclassifyChapters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
              title="Auto-assign all questions to their standard NCERT Subject & Chapter"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reclassifying ? 'animate-spin' : ''}`} />
              {reclassifying ? 'Re-classifying...' : 'Re-classify Chapters'}
            </button>

            <button
              type="button"
              onClick={() => setCleanupModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
              title="Delete all questions except those in published live test(s)"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Keep Only Live Test Questions
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:from-blue-700 hover:to-cyan-700"
            >
              <Plus className="h-4 w-4" />
              Add Question
            </button>
          </div>
        </div>

        {/* Row 2: Subject Filter Tabs with Live Counts */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => {
              setSubjectFilter('');
              setChapterFilter('');
            }}
            className={`shrink-0 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              subjectFilter === ''
                ? 'bg-blue-600 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            All Subjects ({subjectTabs.totalAll})
          </button>
          {subjectTabs.ordered.map((s) => (
            <button
              key={s.subject}
              type="button"
              onClick={() => {
                setSubjectFilter(s.subject);
                setChapterFilter('');
              }}
              className={`shrink-0 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                subjectFilter.toLowerCase() === s.subject.toLowerCase()
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {s.subject} ({s.count})
            </button>
          ))}
        </div>

        {/* Row 3: Dynamic Chapter Dropdown, Difficulty, Type, Search, Select All Filtered */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 border-t border-slate-100 pt-3">
          <select
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
            className="lg:col-span-3 rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
          >
            <option value="">
              All Chapters ({chapterCounts.reduce((s, c) => s + c.count, 0)})
            </option>
            {subjectFilter ? (
              (() => {
                const subjKey = normalizeSubjectKey(subjectFilter);
                const grp = NCERT_CHAPTERS[subjKey];
                const countMap = new Map(
                  chapterCounts
                    .filter((c) => normalizeSubjectKey(c.subject) === subjKey)
                    .map((c) => [c.chapter, c.count])
                );
                return (
                  <>
                    <optgroup label={`${subjKey} — Class 11`}>
                      {grp.class11.map((ch) => (
                        <option key={ch} value={ch}>
                          {ch} ({countMap.get(ch) || 0})
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label={`${subjKey} — Class 12`}>
                      {grp.class12.map((ch) => (
                        <option key={ch} value={ch}>
                          {ch} ({countMap.get(ch) || 0})
                        </option>
                      ))}
                    </optgroup>
                  </>
                );
              })()
            ) : (
              chapterCounts.map((c) => (
                <option key={`${c.subject}-${c.chapter}`} value={c.chapter}>
                  {c.subject}: {c.chapter} ({c.count})
                </option>
              ))
            )}
          </select>

          <select
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value)}
            className="lg:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
          >
            <option value="">All Difficulty</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="lg:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
          >
            <option value="">All Types</option>
            <option value="MCQ_SINGLE">MCQ Single</option>
            <option value="MultiCorrect">MultiCorrect (JEE Adv)</option>
            <option value="MCQ_MULTI">MCQ Multi</option>
            <option value="NUMERICAL">Numerical</option>
          </select>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchQuestions();
            }}
            className="lg:col-span-3 relative"
          >
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search text, chapter, tag..."
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs sm:text-sm"
            />
          </form>

          <button
            type="button"
            disabled={questions.length === 0}
            onClick={() => toggleSelectMany(questions)}
            className="lg:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            {allFilteredSelected ? (
              <>
                <CheckSquare className="h-4 w-4 text-blue-600" />
                Deselect Filtered
              </>
            ) : (
              <>
                <Square className="h-4 w-4" />
                Select All ({questions.length})
              </>
            )}
          </button>
        </div>
      </div>

      {/* Question List / Grouped View */}
      <div className={selectedCount > 0 ? 'pb-24' : ''}>
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Loading question bank...
          </div>
        ) : questions.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">
              No questions found in the Question Bank for this filter.
            </p>
            <p className="text-xs text-slate-500">
              Import a JSON/CSV paper or add questions manually to build your Spectrum CBT bank.
            </p>
            <div className="pt-1 flex flex-wrap justify-center gap-2">
              <Link
                to="/admin/json-importer"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2 text-xs font-semibold text-white"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Import Test via JSON
              </Link>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Question Manually
              </button>
            </div>
          </div>
        ) : viewMode === 'list' ? (
          <div className="space-y-4">
            <p className="text-xs font-medium text-slate-500">
              Showing {questions.length} of {totalMatching} matching questions
            </p>
            {questions.map(renderQuestionCard)}
          </div>
        ) : (
          <div className="space-y-6">
            <p className="text-xs font-medium text-slate-500">
              Showing {questions.length} of {totalMatching} matching questions grouped by Subject → Chapter
            </p>
            {groupedBySubjectChapter.map((subjGroup) => {
              const subjCollapsed = Boolean(collapsedGroups[`subj:${subjGroup.subject}`]);
              return (
                <div
                  key={subjGroup.subject}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleCollapse(`subj:${subjGroup.subject}`)}
                    className="flex w-full items-center justify-between bg-white px-5 py-3.5 text-left border-b border-slate-200 hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-2.5">
                      {subjCollapsed ? (
                        <ChevronRight className="h-4 w-4 text-slate-500" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-500" />
                      )}
                      <h3 className="text-base font-bold text-slate-900">{subjGroup.subject}</h3>
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                        {subjGroup.total} Qs
                      </span>
                    </div>
                    <span className="text-xs text-slate-500">
                      {subjGroup.chapters.length} chapter(s)
                    </span>
                  </button>

                  {!subjCollapsed && (
                    <div className="p-4 space-y-4">
                      {subjGroup.chapters.map((chapGroup) => {
                        const chapKey = `chap:${subjGroup.subject}:${chapGroup.chapter}`;
                        const chapCollapsed = Boolean(collapsedGroups[chapKey]);
                        const allChapSelected = chapGroup.items.every((q) =>
                          Boolean(selectedMap[q._id])
                        );
                        return (
                          <div
                            key={chapKey}
                            className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-4 py-2.5 border-b border-slate-200">
                              <button
                                type="button"
                                onClick={() => toggleCollapse(chapKey)}
                                className="flex items-center gap-2 text-left"
                              >
                                {chapCollapsed ? (
                                  <ChevronRight className="h-4 w-4 text-slate-500" />
                                ) : (
                                  <ChevronDown className="h-4 w-4 text-slate-500" />
                                )}
                                <span className="text-sm font-bold text-slate-800">
                                  {chapGroup.chapter}
                                </span>
                                <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-cyan-800">
                                  {chapGroup.items.length} Qs
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => toggleSelectMany(chapGroup.items)}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                                  allChapSelected
                                    ? 'bg-blue-600 text-white'
                                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <CheckSquare className="h-3.5 w-3.5" />
                                {allChapSelected
                                  ? 'Deselect Chapter'
                                  : `Select All in Chapter (${chapGroup.items.length})`}
                              </button>
                            </div>

                            {!chapCollapsed && (
                              <div className="p-3 sm:p-4 space-y-3">
                                {chapGroup.items.map(renderQuestionCard)}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Sticky Bottom Selection Action Bar */}
      {selectedCount > 0 && (
        <div className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-5xl -translate-x-1/2 rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-white shadow-2xl sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-bold">
                {selectedCount} Question{selectedCount > 1 ? 's' : ''} Selected
                <span className="ml-2 text-xs font-semibold text-cyan-300">
                  ({selectedTotalMarks} Marks)
                </span>
              </p>
              <p className="text-xs text-slate-300">
                Physics: {selectedSummary.Physics}, Chemistry: {selectedSummary.Chemistry}, Maths:{' '}
                {selectedSummary.Mathematics}, Biology: {selectedSummary.Biology}
                {selectedSummary.Other > 0 ? `, Other: ${selectedSummary.Other}` : ''}
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedMap({})}
                className="rounded-xl border border-slate-600 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                Clear Selection
              </button>
              <button
                type="button"
                onClick={openCreateTestModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 px-4 py-2 text-xs font-bold text-white shadow-md hover:from-blue-600 hover:to-cyan-600"
              >
                Create Test with Selected
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cleanup to Live Test Confirmation Modal */}
      {cleanupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center gap-2.5 text-red-700">
              <Trash2 className="h-5 w-5 shrink-0 text-red-600" />
              <h2 className="text-lg font-bold">Keep Only Live Test Questions?</h2>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed mb-5">
              This will permanently delete all questions from previous, draft, archived, or deleted
              tests and keep only the questions from the currently published live test.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                disabled={cleaningUp}
                onClick={() => setCleanupModalOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={cleaningUp}
                onClick={handleCleanupToLive}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
              >
                {cleaningUp ? 'Cleaning...' : 'Yes, Keep Only Live Questions'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Test with Selected Modal */}
      {createTestOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Create Test from Selected Questions
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedCount} Questions • Auto-calculated Total Marks:{' '}
                  <strong className="text-emerald-700">{selectedTotalMarks}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateTestOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Test Title *
                </label>
                <input
                  type="text"
                  value={testForm.title}
                  onChange={(e) => setTestForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g., Spectrum Physics & Chemistry Part Test #1"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Exam</label>
                  <select
                    value={testForm.exam}
                    onChange={(e) => setTestForm((p) => ({ ...p, exam: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="JEE_MAIN">JEE Main</option>
                    <option value="JEE_ADVANCED">JEE Advanced</option>
                    <option value="NEET">NEET</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Test Type
                  </label>
                  <select
                    value={testForm.testType}
                    onChange={(e) => setTestForm((p) => ({ ...p, testType: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="FULL_MOCK">Full Mock Test</option>
                    <option value="PART_TEST">Part Test</option>
                    <option value="CHAPTER_TEST">Chapter Test</option>
                    <option value="PYQ">PYQ Paper</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Duration (mins)
                  </label>
                  <input
                    type="number"
                    min={5}
                    value={testForm.durationMinutes}
                    onChange={(e) =>
                      setTestForm((p) => ({ ...p, durationMinutes: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {testForm.testType === 'PYQ' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Year</label>
                    <input
                      type="number"
                      value={testForm.year}
                      onChange={(e) => setTestForm((p) => ({ ...p, year: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Shift / Date
                    </label>
                    <input
                      type="text"
                      value={testForm.shift}
                      onChange={(e) => setTestForm((p) => ({ ...p, shift: e.target.value }))}
                      placeholder="e.g., Shift 1"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Calendar className="h-4 w-4 text-blue-600" />
                    Schedule
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTestForm((p) => ({ ...p, scheduleMode: 'always' }))}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                        testForm.scheduleMode === 'always'
                          ? 'bg-blue-600 text-white'
                          : 'border border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      Always Open / Live Now
                    </button>
                    <button
                      type="button"
                      onClick={() => setTestForm((p) => ({ ...p, scheduleMode: 'scheduled' }))}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                        testForm.scheduleMode === 'scheduled'
                          ? 'bg-blue-600 text-white'
                          : 'border border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      Schedule Window
                    </button>
                  </div>
                </div>

                {testForm.scheduleMode === 'scheduled' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Start Time
                      </label>
                      <input
                        type="datetime-local"
                        value={testForm.startTime}
                        onChange={(e) =>
                          setTestForm((p) => ({ ...p, startTime: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        End Time
                      </label>
                      <input
                        type="datetime-local"
                        value={testForm.endTime}
                        onChange={(e) => setTestForm((p) => ({ ...p, endTime: e.target.value }))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={testForm.showResultImmediately}
                    onChange={(e) =>
                      setTestForm((p) => ({ ...p, showResultImmediately: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  Show Scorecard &amp; Solutions Immediately After Submit
                </label>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateTestOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={creatingTest}
                  onClick={() => handleCreateTestFromBank('draft')}
                  className="rounded-xl border border-blue-300 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
                >
                  {creatingTest ? 'Creating...' : 'Save as Draft'}
                </button>
                <button
                  type="button"
                  disabled={creatingTest}
                  onClick={() => handleCreateTestFromBank('published')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:from-emerald-700 hover:to-teal-700 disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {creatingTest ? 'Publishing...' : 'Publish Live'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Question Modal (with Ctrl+V Diagram Upload) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingId ? 'Edit Question' : 'Add Question'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Exam</label>
                  <select
                    value={form.exam}
                    onChange={(e) => setForm({ ...form, exam: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="JEE_MAIN">JEE Main</option>
                    <option value="JEE_ADVANCED">JEE Advanced</option>
                    <option value="NEET">NEET</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Type</label>
                  <select
                    value={form.questionType}
                    onChange={(e) => setForm({ ...form, questionType: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="MCQ_SINGLE">MCQ Single</option>
                    <option value="MultiCorrect">MultiCorrect (JEE Adv)</option>
                    <option value="MCQ_MULTI">MCQ Multi</option>
                    <option value="NUMERICAL">Numerical</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Difficulty
                  </label>
                  <select
                    value={form.difficulty}
                    onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Subject</label>
                  <select
                    required
                    value={normalizeSubjectKey(form.subject)}
                    onChange={(e) => {
                      const nextSubj = e.target.value;
                      const validChaps = getAllChaptersForSubject(nextSubj);
                      setForm({
                        ...form,
                        subject: nextSubj,
                        chapter: validChaps.includes(form.chapter) ? form.chapter : validChaps[0],
                      });
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="Physics">Physics</option>
                    <option value="Chemistry">Chemistry</option>
                    <option value="Mathematics">Mathematics</option>
                    <option value="Biology">Biology</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Chapter (NCERT)
                  </label>
                  <select
                    required
                    value={form.chapter}
                    onChange={(e) => setForm({ ...form, chapter: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    {(() => {
                      const subjKey = normalizeSubjectKey(form.subject);
                      const grp = NCERT_CHAPTERS[subjKey];
                      const allValid = [...grp.class11, ...grp.class12];
                      return (
                        <>
                          {form.chapter && !allValid.includes(form.chapter) && (
                            <option value={form.chapter}>{form.chapter}</option>
                          )}
                          <optgroup label="Class 11">
                            {grp.class11.map((ch) => (
                              <option key={ch} value={ch}>
                                {ch}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Class 12">
                            {grp.class12.map((ch) => (
                              <option key={ch} value={ch}>
                                {ch}
                              </option>
                            ))}
                          </optgroup>
                        </>
                      );
                    })()}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Concept Tag
                  </label>
                  <input
                    type="text"
                    placeholder="Concept Tag"
                    value={form.conceptTag}
                    onChange={(e) => setForm({ ...form, conceptTag: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Question Text (supports KaTeX $...$)
                </label>
                <textarea
                  rows={3}
                  required
                  value={form.questionText}
                  onChange={(e) => setForm({ ...form, questionText: e.target.value })}
                  onPaste={(e) => handlePasteImage(e, 'question')}
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm"
                />
              </div>

              {/* Question Image Upload (Browse / Ctrl+V) */}
              <div
                onPaste={(e) => handlePasteImage(e, 'question')}
                tabIndex={0}
                className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs focus:border-blue-500 focus:outline-none"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                    <UploadCloud className="h-4 w-4 text-blue-600" />
                    Question Diagram (Click Browse or Ctrl+V paste here)
                  </span>
                  <label className="cursor-pointer rounded-lg border border-blue-200 bg-white px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-50">
                    {uploadingTarget === 'question' ? 'Uploading...' : 'Browse Image'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => uploadSingleImage(e.target.files?.[0], 'question')}
                    />
                  </label>
                </div>
                {form.questionImageUrl && (
                  <div className="mt-2 flex items-start gap-3">
                    <ZoomableImage
                      src={form.questionImageUrl}
                      alt="Question preview"
                      className="max-h-28"
                    />
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, questionImageUrl: '' }))}
                      className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              {form.questionType !== 'NUMERICAL' && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {[0, 1, 2, 3].map((idx) => (
                    <div key={idx} className="space-y-1.5 rounded-xl border border-slate-200 p-2.5">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          required={!form.optionImages?.[idx]}
                          placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                          value={form.options[idx] || ''}
                          onChange={(e) => {
                            const next = [...form.options];
                            next[idx] = e.target.value;
                            setForm({ ...form, options: next });
                          }}
                          onPaste={(e) => handlePasteImage(e, `option-${idx}`)}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                        />
                        <label
                          title="Attach option diagram"
                          className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-blue-50 hover:text-blue-600"
                        >
                          <ImagePlus className="h-4 w-4" />
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) =>
                              uploadSingleImage(e.target.files?.[0], `option-${idx}`)
                            }
                          />
                        </label>
                      </div>
                      {form.optionImages?.[idx] && (
                        <div className="flex items-center gap-2">
                          <ZoomableImage
                            src={form.optionImages[idx]}
                            alt={`Option ${idx}`}
                            className="max-h-16"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setForm((p) => {
                                const nextImgs = [...(p.optionImages || ['', '', '', ''])];
                                nextImgs[idx] = '';
                                return { ...p, optionImages: nextImgs };
                              })
                            }
                            className="text-[11px] font-semibold text-red-600"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Correct Answer
                  </label>
                  <input
                    type="text"
                    required
                    value={form.correctAnswer}
                    onChange={(e) => setForm({ ...form, correctAnswer: e.target.value })}
                    placeholder={form.questionType === 'NUMERICAL' ? 'e.g. 6' : 'e.g. A or A,C'}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Marks</label>
                  <input
                    type="number"
                    value={form.marks}
                    onChange={(e) => setForm({ ...form, marks: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Negative Marks
                  </label>
                  <input
                    type="number"
                    value={form.negativeMarks}
                    onChange={(e) => setForm({ ...form, negativeMarks: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Solution</label>
                <textarea
                  rows={2}
                  value={form.solution}
                  onChange={(e) => setForm({ ...form, solution: e.target.value })}
                  onPaste={(e) => handlePasteImage(e, 'solution')}
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm"
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700">
                    <ImagePlus className="h-3.5 w-3.5" />
                    {uploadingTarget === 'solution' ? 'Uploading...' : 'Attach Solution Diagram'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => uploadSingleImage(e.target.files?.[0], 'solution')}
                    />
                  </label>
                  {form.solutionImageUrl && (
                    <div className="flex items-center gap-2">
                      <ZoomableImage
                        src={form.solutionImageUrl}
                        alt="Solution preview"
                        className="max-h-16"
                      />
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, solutionImageUrl: '' }))}
                        className="text-[11px] font-semibold text-red-600"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingId ? 'Update Question' : 'Create Question'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
