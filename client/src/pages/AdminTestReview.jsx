import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Sparkles,
  Languages,
  CheckCircle2,
  Trash2,
  Pencil,
  Save,
  X,
  Loader2,
  Calendar,
  ImagePlus,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import MathText from '../components/MathText';
import ZoomableImage from '../components/ZoomableImage';
import { ADMIN_NAV_ITEMS } from '../constants/adminNav';
import { apiRequest, getStoredToken } from '../services/api';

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

function toLocalDatetimeValue(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminTestReview() {
  const { testId } = useParams();
  const navigate = useNavigate();

  const [test, setTest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');

  const [previewLang, setPreviewLang] = useState('en');
  const [translating, setTranslating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [regenId, setRegenId] = useState(null);

  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [showResultImmediately, setShowResultImmediately] = useState(true);
  const [testTitle, setTestTitle] = useState('');

  // Inline question edit state
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState('');

  const loadTest = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/admin/tests/${testId}`);
      setTest(data.test);
      setTestTitle(data.test.title || '');
      setStartTime(toLocalDatetimeValue(data.test.startTime));
      setEndTime(toLocalDatetimeValue(data.test.endTime));
      setShowResultImmediately(Boolean(data.test.showResultImmediately));
    } catch (err) {
      setError(err.message || 'Failed to load test');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTest();
  }, [testId]);

  const handleTranslateHindi = async () => {
    setTranslating(true);
    setError('');
    setBanner('');
    try {
      const data = await apiRequest(`/admin/ai/translate-test/${testId}`, {
        method: 'POST',
      });
      setTest(data.test);
      setPreviewLang('hi');
      setBanner(`Translated ${data.translatedCount} question(s) to Hindi.`);
    } catch (err) {
      setError(err.message || 'Hindi translation failed');
    } finally {
      setTranslating(false);
    }
  };

  const handleRegenerate = async (questionId) => {
    setRegenId(questionId);
    setError('');
    setBanner('');
    try {
      const data = await apiRequest(`/admin/ai/regenerate-question/${questionId}`, {
        method: 'POST',
        body: JSON.stringify({
          instruction: 'Make it harder with fresh numerical values and conceptual depth',
        }),
      });
      setTest((prev) => ({
        ...prev,
        questions: prev.questions.map((q) => (q._id === questionId ? data.question : q)),
      }));
      setBanner('Question regenerated with AI.');
    } catch (err) {
      setError(err.message || 'Failed to regenerate question');
    } finally {
      setRegenId(null);
    }
  };

  const handleRemoveQuestion = async (questionId) => {
    setError('');
    try {
      const remainingIds = test.questions
        .filter((q) => q._id !== questionId)
        .map((q) => q._id);

      const data = await apiRequest(`/admin/tests/${testId}`, {
        method: 'PUT',
        body: JSON.stringify({ questions: remainingIds }),
      });
      setTest(data.test);
      setBanner('Question removed from test.');
    } catch (err) {
      setError(err.message || 'Failed to remove question');
    }
  };

  const startEditing = (q) => {
    setEditingId(q._id);
    setEditDraft({
      questionText: q.questionText,
      questionImageUrl: q.questionImageUrl || '',
      options: [...(q.options || [])],
      optionImages: q.optionImages?.length ? [...q.optionImages] : ['', '', '', ''],
      correctAnswer: Array.isArray(q.correctAnswer)
        ? q.correctAnswer.join(',')
        : String(q.correctAnswer ?? ''),
      solution: q.solution || '',
      solutionImageUrl: q.solutionImageUrl || '',
      marks: q.marks ?? 4,
      negativeMarks: q.negativeMarks ?? 1,
      difficulty: q.difficulty || 'medium',
      questionType: q.questionType,
    });
  };

  const handleEditImageUpload = async (file, targetKey, optionIdx = null) => {
    if (!file) return;
    setUploadingTarget(optionIdx !== null ? `${targetKey}-${optionIdx}` : targetKey);
    setError('');
    try {
      const imageUrl = await uploadImageFile(file);
      if (targetKey === 'question') {
        setEditDraft((prev) => ({ ...prev, questionImageUrl: imageUrl }));
      } else if (targetKey === 'solution') {
        setEditDraft((prev) => ({ ...prev, solutionImageUrl: imageUrl }));
      } else if (targetKey === 'option' && optionIdx !== null) {
        setEditDraft((prev) => {
          const nextImgs = [...(prev.optionImages || ['', '', '', ''])];
          nextImgs[optionIdx] = imageUrl;
          return { ...prev, optionImages: nextImgs };
        });
      }
    } catch (err) {
      setError(err.message || 'Image upload failed');
    } finally {
      setUploadingTarget('');
    }
  };

  const handlePasteImage = (e, targetKey) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          handleEditImageUpload(file, targetKey);
        }
        break;
      }
    }
  };

  const saveEdit = async () => {
    if (!editingId || !editDraft) return;
    setSavingEdit(true);
    setError('');
    try {
      let parsedAnswer = editDraft.correctAnswer;
      if (editDraft.questionType === 'MCQ_MULTI') {
        parsedAnswer = editDraft.correctAnswer
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean);
      } else if (editDraft.questionType === 'NUMERICAL') {
        parsedAnswer = Number(editDraft.correctAnswer);
      } else {
        parsedAnswer = editDraft.correctAnswer.trim().toUpperCase();
      }

      const data = await apiRequest(`/admin/tests/${testId}/questions/${editingId}`, {
        method: 'PUT',
        body: JSON.stringify({
          questionText: editDraft.questionText,
          questionImageUrl: editDraft.questionImageUrl || '',
          options: editDraft.options,
          optionImages: editDraft.questionType === 'NUMERICAL' ? [] : editDraft.optionImages || ['', '', '', ''],
          correctAnswer: parsedAnswer,
          solution: editDraft.solution,
          solutionImageUrl: editDraft.solutionImageUrl || '',
          marks: Number(editDraft.marks),
          negativeMarks: Number(editDraft.negativeMarks),
          difficulty: editDraft.difficulty,
        }),
      });

      setTest(data.test);
      setEditingId(null);
      setEditDraft(null);
      setBanner('Question updated.');
    } catch (err) {
      setError(err.message || 'Failed to save question');
    } finally {
      setSavingEdit(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    setError('');
    try {
      await apiRequest(`/admin/tests/${testId}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: testTitle,
          status: 'published',
          startTime: startTime ? new Date(startTime).toISOString() : undefined,
          endTime: endTime ? new Date(endTime).toISOString() : undefined,
          showResultImmediately,
        }),
      });
      navigate('/admin/tests');
    } catch (err) {
      setError(err.message || 'Failed to publish test');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <DashboardLayout
      title="Draft Review & Publish"
      subtitle={test ? `${test.exam.replace('_', ' ')} • ${test.questions?.length || 0} Questions • ${test.totalMarks} Marks` : 'Loading test...'}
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

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">
          Loading test review queue...
        </div>
      ) : test ? (
        <div className="space-y-6">
          {/* Publish & Schedule Controls */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex-1">
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                  Test Title
                </label>
                <input
                  type="text"
                  value={testTitle}
                  onChange={(e) => setTestTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-cyan-500 focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2 lg:pt-5">
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                  <button
                    type="button"
                    onClick={() => setPreviewLang('en')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      previewLang === 'en' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewLang('hi')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      previewLang === 'hi' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    हिंदी
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleTranslateHindi}
                  disabled={translating}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-50 px-3.5 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 disabled:opacity-60"
                >
                  {translating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Languages className="h-4 w-4" />
                  )}
                  Translate Full Paper to Hindi
                </button>

                <button
                  type="button"
                  onClick={handlePublish}
                  disabled={publishing}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:from-blue-700 hover:to-cyan-700 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {publishing ? 'Publishing...' : 'Publish Test'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-600">
                  <Calendar className="h-3.5 w-3.5" /> Start Time
                </label>
                <input
                  type="datetime-local"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-600">
                  <Calendar className="h-3.5 w-3.5" /> End Time
                </label>
                <input
                  type="datetime-local"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-cyan-500"
                />
              </div>
              <div className="flex items-end pb-1.5">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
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
          </div>

          {/* Question Cards */}
          <div className="space-y-4">
            {test.questions.map((q, index) => {
              const isEditing = editingId === q._id;
              const qText =
                previewLang === 'hi' && q.questionTextHi ? q.questionTextHi : q.questionText;
              const qOpts =
                previewLang === 'hi' && q.optionsHi?.length ? q.optionsHi : q.options || [];
              const qSol = previewLang === 'hi' && q.solutionHi ? q.solutionHi : q.solution;

              return (
                <div
                  key={q._id}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
                        Q{index + 1}
                      </span>
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                        {q.subject} • {q.chapter}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {q.questionType}
                      </span>
                      <span className="rounded-full bg-cyan-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-cyan-700">
                        {q.difficulty}
                      </span>
                      <span className="text-xs text-slate-500">
                        +{q.marks} / -{q.negativeMarks}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRegenerate(q._id)}
                        disabled={regenId === q._id}
                        className="inline-flex items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 disabled:opacity-60"
                      >
                        {regenId === q._id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        Make Harder / Regenerate
                      </button>

                      {!isEditing && !q.questionImageUrl && (
                        <button
                          type="button"
                          onClick={() => startEditing(q)}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <ImagePlus className="h-3.5 w-3.5" />
                          Add Diagram
                        </button>
                      )}

                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => startEditing(q)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Edit question"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleRemoveQuestion(q._id)}
                        className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                        title="Remove from test"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-3 border-t border-slate-100 pt-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-600">
                          Question Text (KaTeX supported • Ctrl+V to paste diagram screenshot)
                        </label>
                        <textarea
                          rows={3}
                          value={editDraft.questionText}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, questionText: e.target.value })
                          }
                          onPaste={(e) => handlePasteImage(e, 'question')}
                          className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
                        />
                      </div>

                      {/* Question Image Upload Box */}
                      <div
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const file = e.dataTransfer.files?.[0];
                          if (file) handleEditImageUpload(file, 'question');
                        }}
                        onPaste={(e) => handlePasteImage(e, 'question')}
                        tabIndex={0}
                        className="rounded-xl border-2 border-dashed border-cyan-300 bg-cyan-50/40 p-3.5 text-center outline-none focus:border-blue-500"
                      >
                        {editDraft.questionImageUrl ? (
                          <div className="space-y-2">
                            <img
                              src={editDraft.questionImageUrl}
                              alt="Question diagram"
                              className="mx-auto max-h-44 rounded-lg border border-slate-200 bg-white object-contain"
                            />
                            <button
                              type="button"
                              onClick={() => setEditDraft({ ...editDraft, questionImageUrl: '' })}
                              className="text-xs font-semibold text-red-600 hover:underline"
                            >
                              Remove Image
                            </button>
                          </div>
                        ) : (
                          <label className="flex cursor-pointer flex-col items-center gap-1 text-xs text-slate-600">
                            {uploadingTarget === 'question' ? (
                              <Loader2 className="h-4 w-4 animate-spin text-cyan-600" />
                            ) : (
                              <ImagePlus className="h-4 w-4 text-cyan-600" />
                            )}
                            <span className="font-semibold text-slate-800">
                              Click to Browse, Drag &amp; Drop, or Ctrl+V Paste Question Image
                            </span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={(e) => handleEditImageUpload(e.target.files?.[0], 'question')}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>

                      {editDraft.questionType !== 'NUMERICAL' && (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {editDraft.options.map((opt, idx) => {
                            const label = String.fromCharCode(65 + idx);
                            const optImg = editDraft.optionImages?.[idx] || '';
                            return (
                              <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-2 space-y-1.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-white">
                                    {label}
                                  </span>
                                  <input
                                    type="text"
                                    value={opt}
                                    onChange={(e) => {
                                      const next = [...editDraft.options];
                                      next[idx] = e.target.value;
                                      setEditDraft({ ...editDraft, options: next });
                                    }}
                                    placeholder={`Option ${label}`}
                                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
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
                                      onChange={(e) => handleEditImageUpload(e.target.files?.[0], 'option', idx)}
                                      className="hidden"
                                    />
                                  </label>
                                </div>
                                {optImg && (
                                  <div className="flex items-center gap-2">
                                    <img
                                      src={optImg}
                                      alt={`Option ${label}`}
                                      className="h-12 rounded border border-slate-200 bg-white object-contain"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextImgs = [...(editDraft.optionImages || ['', '', '', ''])];
                                        nextImgs[idx] = '';
                                        setEditDraft({ ...editDraft, optionImages: nextImgs });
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
                      )}

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-600">
                            Correct Answer
                          </label>
                          <input
                            type="text"
                            value={editDraft.correctAnswer}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, correctAnswer: e.target.value })
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-600">
                            Marks
                          </label>
                          <input
                            type="number"
                            value={editDraft.marks}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, marks: e.target.value })
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-600">
                            Negative Marks
                          </label>
                          <input
                            type="number"
                            value={editDraft.negativeMarks}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, negativeMarks: e.target.value })
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="mb-1 block text-xs font-medium text-slate-600">
                          Solution (Ctrl+V to paste solution image)
                        </label>
                        <textarea
                          rows={2}
                          value={editDraft.solution}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, solution: e.target.value })
                          }
                          onPaste={(e) => handlePasteImage(e, 'solution')}
                          className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
                        />
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                            <ImagePlus className="h-3.5 w-3.5 text-cyan-600" />
                            {uploadingTarget === 'solution' ? 'Uploading...' : 'Attach Solution Image'}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={(e) => handleEditImageUpload(e.target.files?.[0], 'solution')}
                              className="hidden"
                            />
                          </label>
                          {editDraft.solutionImageUrl && (
                            <div className="flex items-center gap-2">
                              <img
                                src={editDraft.solutionImageUrl}
                                alt="Solution"
                                className="h-12 rounded border border-slate-200 object-contain"
                              />
                              <button
                                type="button"
                                onClick={() => setEditDraft({ ...editDraft, solutionImageUrl: '' })}
                                className="text-xs font-semibold text-red-600"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditDraft(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                          <X className="h-3.5 w-3.5" /> Cancel
                        </button>
                        <button
                          type="button"
                          onClick={saveEdit}
                          disabled={savingEdit}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          <Save className="h-3.5 w-3.5" /> {savingEdit ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="text-sm leading-relaxed text-slate-900 space-y-2.5">
                        <MathText text={qText} />
                        {q.questionImageUrl && (
                          <div>
                            <ZoomableImage
                              src={q.questionImageUrl}
                              alt="Question diagram"
                              className="max-h-56"
                            />
                          </div>
                        )}
                      </div>

                      {qOpts.length > 0 && (
                        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {qOpts.map((opt, idx) => {
                            const label = String.fromCharCode(65 + idx);
                            const optImg = q.optionImages?.[idx];
                            const isCorrect = Array.isArray(q.correctAnswer)
                              ? q.correctAnswer.includes(label)
                              : String(q.correctAnswer) === label;
                            return (
                              <div
                                key={idx}
                                className={`rounded-xl border px-3.5 py-2 text-sm space-y-1.5 ${
                                  isCorrect
                                    ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950'
                                    : 'border-slate-200 bg-slate-50 text-slate-700'
                                }`}
                              >
                                <div>
                                  <span className="mr-2 font-bold">{label}.</span>
                                  <MathText text={opt} />
                                </div>
                                {optImg && (
                                  <div>
                                    <ZoomableImage
                                      src={optImg}
                                      alt={`Option ${label}`}
                                      className="max-h-28"
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="mt-3 rounded-xl bg-slate-50 px-4 py-2.5 text-xs text-slate-700 space-y-1.5">
                        <div>
                          <span className="font-semibold text-slate-900">Answer: </span>
                          {Array.isArray(q.correctAnswer)
                            ? q.correctAnswer.join(', ')
                            : String(q.correctAnswer)}
                        </div>
                        {(qSol || q.solutionImageUrl) && (
                          <div className="text-slate-600 space-y-1.5">
                            {qSol && (
                              <div>
                                <span className="font-semibold text-slate-800">Solution: </span>
                                <MathText text={qSol} />
                              </div>
                            )}
                            {q.solutionImageUrl && (
                              <div>
                                <ZoomableImage
                                  src={q.solutionImageUrl}
                                  alt="Solution diagram"
                                  className="max-h-48"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
