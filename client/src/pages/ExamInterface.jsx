import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Clock,
  AlertTriangle,
  Languages,
  CheckCircle2,
  Send,
  Delete,
  X,
  LayoutGrid,
  Check,
} from 'lucide-react';
import MathText from '../components/MathText';
import ZoomableImage from '../components/ZoomableImage';
import { apiRequest, getStoredToken } from '../services/api';

import { API_BASE_URL } from '../services/api';

function formatTimer(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = String(Math.floor(s / 3600)).padStart(2, '0');
  const mins = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const secs = String(s % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

function hasAnswerValue(response) {
  if (response === null || response === undefined) return false;
  if (Array.isArray(response)) return response.length > 0;
  return String(response).trim() !== '';
}

const PALETTE_STYLES = {
  not_visited: 'bg-slate-200 text-slate-700 border-slate-300',
  not_answered: 'bg-red-500 text-white border-red-600',
  answered: 'bg-emerald-500 text-white border-emerald-600',
  marked_for_review: 'bg-purple-600 text-white border-purple-700',
  answered_and_marked: 'bg-purple-600 text-white border-purple-700 relative',
};

export default function ExamInterface() {
  const { testId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const preloadedStartData = location.state?.startData || null;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [test, setTest] = useState(null);
  const [attemptId, setAttemptId] = useState(null);
  const [answersMap, setAnswersMap] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [lang, setLang] = useState('en');
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [violationCount, setViolationCount] = useState(0);
  const [showStrike1Modal, setShowStrike1Modal] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const questionStartRef = useRef(Date.now());
  const autoSubmittedRef = useRef(false);
  const answersMapRef = useRef({});
  const currentQuestionIdRef = useRef(null);
  const submitExamRef = useRef(null);
  const violationCountRef = useRef(0);
  const lastViolationAtRef = useRef(0);

  // Start attempt (or use preloadedStartData from ExamInstructions)
  useEffect(() => {
    let active = true;
    const initFromData = (data) => {
      if (!active) return;
      setTest(data.test);
      setAttemptId(data.attempt._id);
      setRemainingSeconds(data.remainingSeconds);
      const initialViolations = data.attempt.tabSwitchCount || data.attempt.tabSwitchWarnings || 0;
      setViolationCount(initialViolations);
      violationCountRef.current = initialViolations;

      const initialMap = {};
      for (const a of data.attempt.answers || []) {
        initialMap[String(a.questionId)] = {
          response: a.response ?? null,
          status: a.status || 'not_visited',
          timeSpentSeconds: a.timeSpentSeconds || 0,
        };
      }

      // Merge localStorage backup if present
      const backupRaw = localStorage.getItem(`nta_exam_backup_${data.attempt._id}`);
      if (backupRaw) {
        try {
          const backup = JSON.parse(backupRaw);
          Object.keys(backup).forEach((qId) => {
            if (initialMap[qId] && backup[qId]) {
              initialMap[qId] = { ...initialMap[qId], ...backup[qId] };
            }
          });
        } catch {
          // ignore corrupted backup
        }
      }

      // Mark first question as not_answered if still not_visited
      const firstQ = data.test.questions[0];
      if (firstQ && initialMap[firstQ._id]?.status === 'not_visited') {
        initialMap[firstQ._id].status = 'not_answered';
      }

      setAnswersMap(initialMap);
      questionStartRef.current = Date.now();
    };

    if (preloadedStartData) {
      initFromData(preloadedStartData);
      setLoading(false);
    } else {
      apiRequest(`/student/tests/${testId}/start`, { method: 'POST' })
        .then(initFromData)
        .catch((err) => {
          if (active) setError(err.message || 'Unable to start exam');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [testId, preloadedStartData]);

  const buildAnswersPayloadWithCurrentTime = useCallback(() => {
    const mapCopy = { ...answersMapRef.current };
    const activeQId = currentQuestionIdRef.current;
    if (activeQId) {
      const elapsed = Math.max(Math.floor((Date.now() - questionStartRef.current) / 1000), 0);
      const prev = mapCopy[activeQId] || {
        response: null,
        status: 'not_answered',
        timeSpentSeconds: 0,
      };
      mapCopy[activeQId] = {
        ...prev,
        status:
          prev.status === 'not_visited'
            ? hasAnswerValue(prev.response)
              ? 'answered'
              : 'not_answered'
            : prev.status === 'not_answered' && hasAnswerValue(prev.response)
              ? 'answered'
              : prev.status,
        timeSpentSeconds: (prev.timeSpentSeconds || 0) + elapsed,
      };
    }
    return Object.entries(mapCopy).map(([questionId, val]) => ({
      questionId,
      response: val.response,
      status: val.status,
      timeSpentSeconds: val.timeSpentSeconds,
    }));
  }, []);

  const submitExam = useCallback(
    async ({ autoSubmitted = false, reason = 'MANUAL', tabSwitchCount = null } = {}) => {
      if (!attemptId || (submitting && !autoSubmitted)) return;
      if (autoSubmitted) autoSubmittedRef.current = true;
      setSubmitting(true);
      try {
        const answersPayload = buildAnswersPayloadWithCurrentTime();
        const finalViolations =
          tabSwitchCount !== null ? tabSwitchCount : violationCountRef.current;

        await apiRequest(`/student/attempts/${attemptId}/submit`, {
          method: 'POST',
          body: JSON.stringify({
            answers: answersPayload,
            autoSubmitted,
            reason,
            tabSwitchCount: finalViolations,
          }),
        });

        autoSubmittedRef.current = true;
        localStorage.removeItem(`nta_exam_backup_${attemptId}`);
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
        navigate(`/student/results/${attemptId}`, { replace: true });
      } catch (err) {
        setError(err.message || 'Failed to submit exam');
        setSubmitting(false);
      }
    },
    [attemptId, buildAnswersPayloadWithCurrentTime, navigate, submitting]
  );

  submitExamRef.current = submitExam;

  // Countdown timer
  useEffect(() => {
    if (!attemptId || loading) return undefined;
    const interval = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            submitExamRef.current?.({ autoSubmitted: true, reason: 'TIME_UP' });
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [attemptId, loading]);

  // Strict 2-Strike Tab / Window Switch Protection (Desktop + Mobile)
  useEffect(() => {
    if (!attemptId) return undefined;

    const submitOnLeave = () => {
      if (autoSubmittedRef.current) return;
      autoSubmittedRef.current = true;
      const token = getStoredToken();
      const answersPayload = buildAnswersPayloadWithCurrentTime();
      localStorage.removeItem(`nta_exam_backup_${attemptId}`);
      fetch(`${API_BASE_URL}/student/attempts/${attemptId}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          answers: answersPayload,
          autoSubmitted: true,
          reason: 'TAB_SWITCH_VIOLATION',
          tabSwitchCount: Math.max(violationCountRef.current, 1),
        }),
        keepalive: true,
      }).catch(() => {});
    };

    const triggerViolation = () => {
      if (autoSubmittedRef.current) return;
      const now = Date.now();
      // 1.5s debounce so blur + visibilitychange for one switch only counts once
      if (now - lastViolationAtRef.current < 1500) return;
      lastViolationAtRef.current = now;

      const nextCount = violationCountRef.current + 1;
      violationCountRef.current = nextCount;
      setViolationCount(nextCount);

      apiRequest(`/student/attempts/${attemptId}/warning`, { method: 'POST' }).catch(() => {});

      if (nextCount === 1) {
        setShowStrike1Modal(true);
      } else if (nextCount >= 2) {
        setShowStrike1Modal(false);
        submitExamRef.current?.({
          autoSubmitted: true,
          reason: 'TAB_SWITCH_VIOLATION',
          tabSwitchCount: nextCount,
        });
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        triggerViolation();
      }
    };

    const handleWindowBlur = () => {
      triggerViolation();
    };

    const handleBeforeUnload = (e) => {
      if (!autoSubmittedRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', submitOnLeave);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', submitOnLeave);
      submitOnLeave();
    };
  }, [attemptId, buildAnswersPayloadWithCurrentTime]);

  // Persist backup to localStorage and keep ref synced
  useEffect(() => {
    answersMapRef.current = answersMap;
    if (attemptId && Object.keys(answersMap).length > 0) {
      localStorage.setItem(`nta_exam_backup_${attemptId}`, JSON.stringify(answersMap));
    }
  }, [attemptId, answersMap]);

  const questions = test?.questions || [];
  const currentQuestion = questions[currentIndex];
  currentQuestionIdRef.current = currentQuestion ? String(currentQuestion._id) : null;

  const subjects = useMemo(() => {
    const seen = [];
    for (const q of questions) {
      if (!seen.includes(q.subject)) seen.push(q.subject);
    }
    return seen;
  }, [questions]);

  const syncQuestionToServer = async (qId, entry) => {
    if (!attemptId) return;
    try {
      const res = await apiRequest(`/student/attempts/${attemptId}/answer`, {
        method: 'PUT',
        body: JSON.stringify({
          questionId: qId,
          response: entry.response,
          status: entry.status,
          timeSpentSeconds: entry.timeSpentSeconds,
        }),
      });
      if (typeof res.remainingSeconds === 'number') {
        setRemainingSeconds(res.remainingSeconds);
      }
    } catch {
      // Backup remains in localStorage
    }
  };

  const commitTimeAndNavigate = (nextIndex, overrideStatus = null, overrideResponse = undefined) => {
    if (!currentQuestion) return;
    const qId = String(currentQuestion._id);
    const elapsed = Math.floor((Date.now() - questionStartRef.current) / 1000);
    const prevEntry = answersMap[qId] || {
      response: null,
      status: 'not_visited',
      timeSpentSeconds: 0,
    };

    const nextResponse =
      overrideResponse !== undefined ? overrideResponse : prevEntry.response;
    const nextStatus =
      overrideStatus ||
      (prevEntry.status === 'not_visited'
        ? hasAnswerValue(nextResponse)
          ? 'answered'
          : 'not_answered'
        : prevEntry.status);

    const updatedEntry = {
      response: nextResponse,
      status: nextStatus,
      timeSpentSeconds: (prevEntry.timeSpentSeconds || 0) + Math.max(elapsed, 0),
    };

    const nextMap = { ...answersMap, [qId]: updatedEntry };

    // Mark target question as not_answered if it was not_visited
    const targetQ = questions[nextIndex];
    if (targetQ) {
      const tId = String(targetQ._id);
      if (!nextMap[tId] || nextMap[tId].status === 'not_visited') {
        nextMap[tId] = {
          response: nextMap[tId]?.response ?? null,
          status: 'not_answered',
          timeSpentSeconds: nextMap[tId]?.timeSpentSeconds || 0,
        };
      }
    }

    setAnswersMap(nextMap);
    syncQuestionToServer(qId, updatedEntry);
    questionStartRef.current = Date.now();
    setCurrentIndex(nextIndex);
  };

  const updateCurrentResponse = (newResponse) => {
    if (!currentQuestion) return;
    const qId = String(currentQuestion._id);
    setAnswersMap((prev) => ({
      ...prev,
      [qId]: {
        ...(prev[qId] || { status: 'not_answered', timeSpentSeconds: 0 }),
        response: newResponse,
      },
    }));
  };

  const handleSaveAndNext = () => {
    const qId = String(currentQuestion._id);
    const resp = answersMap[qId]?.response;
    const status = hasAnswerValue(resp) ? 'answered' : 'not_answered';
    const nextIdx = currentIndex + 1 < questions.length ? currentIndex + 1 : currentIndex;
    commitTimeAndNavigate(nextIdx, status);
  };

  const handleClearResponse = () => {
    const qId = String(currentQuestion._id);
    const updated = {
      ...(answersMap[qId] || { timeSpentSeconds: 0 }),
      response:
        currentQuestion.questionType === 'MCQ_MULTI' ||
        currentQuestion.questionType === 'MultiCorrect'
          ? []
          : null,
      status: 'not_answered',
    };
    setAnswersMap((prev) => ({ ...prev, [qId]: updated }));
    syncQuestionToServer(qId, updated);
  };

  const handleSaveAndMark = () => {
    const qId = String(currentQuestion._id);
    const resp = answersMap[qId]?.response;
    const status = hasAnswerValue(resp) ? 'answered_and_marked' : 'marked_for_review';
    commitTimeAndNavigate(currentIndex, status);
  };

  const handleMarkAndNext = () => {
    const qId = String(currentQuestion._id);
    const resp = answersMap[qId]?.response;
    const status = hasAnswerValue(resp) ? 'answered_and_marked' : 'marked_for_review';
    const nextIdx = currentIndex + 1 < questions.length ? currentIndex + 1 : currentIndex;
    commitTimeAndNavigate(nextIdx, status);
  };

  const statusCounts = useMemo(() => {
    const counts = {
      not_visited: 0,
      not_answered: 0,
      answered: 0,
      marked_for_review: 0,
      answered_and_marked: 0,
    };
    for (const q of questions) {
      const st = answersMap[String(q._id)]?.status || 'not_visited';
      counts[st] = (counts[st] || 0) + 1;
    }
    return counts;
  }, [questions, answersMap]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="text-center">
          <div className="mx-auto mb-3 h-10 w-10 rounded-full border-4 border-blue-600 border-t-transparent animate-spin" />
          <p className="text-sm font-medium text-slate-700">Initializing NTA CBT Exam Engine...</p>
        </div>
      </div>
    );
  }

  if (error || !test || !currentQuestion) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
        <div className="max-w-md rounded-2xl bg-white p-6 text-center shadow-lg">
          <p className="text-sm font-semibold text-red-600">{error || 'Test unavailable'}</p>
          <button
            type="button"
            onClick={() => navigate('/student/tests')}
            className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Back to Tests
          </button>
        </div>
      </div>
    );
  }

  const currentEntry = answersMap[String(currentQuestion._id)] || {};
  const currentResponse = currentEntry.response;
  const qText =
    lang === 'hi' && currentQuestion.questionTextHi
      ? currentQuestion.questionTextHi
      : currentQuestion.questionText;
  const qOptions =
    lang === 'hi' && currentQuestion.optionsHi?.length
      ? currentQuestion.optionsHi
      : currentQuestion.options || [];

  const handleKeypadPress = (key) => {
    const str = currentResponse === null || currentResponse === undefined ? '' : String(currentResponse);
    if (key === 'CLEAR') {
      updateCurrentResponse('');
    } else if (key === 'BACK') {
      updateCurrentResponse(str.slice(0, -1));
    } else if (key === '-') {
      if (!str.includes('-')) updateCurrentResponse(`-${str}`);
    } else if (key === '.') {
      if (!str.includes('.')) updateCurrentResponse(str ? `${str}.` : '0.');
    } else {
      updateCurrentResponse(`${str}${key}`);
    }
  };

  return (
    <div
      className="h-dvh overflow-hidden flex flex-col bg-slate-50 select-none"
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      onPaste={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
    >
      {/* Top Bar (Fixed) */}
      <header className="shrink-0 z-30 border-b border-slate-700 bg-slate-900 px-3 py-2.5 text-white shadow-sm sm:px-4 sm:py-3">
        <div className="mx-auto max-w-7xl space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold text-cyan-300 sm:text-[11px]">
                <img
                  src="/spectrum-logo.jpg"
                  alt="Spectrum CBT"
                  className="h-4 w-4 shrink-0 rounded-full object-cover sm:h-5 sm:w-5"
                />
                <span className="truncate">Spectrum CBT — Spectrum Career Institute</span>
              </div>
              <h1 className="mt-0.5 truncate text-xs font-bold sm:text-base">{test.title}</h1>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
              <span
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold sm:px-2.5 sm:text-xs ${
                  violationCount >= 1
                    ? 'bg-red-600 text-white ring-1 ring-red-400'
                    : 'bg-slate-800 text-emerald-300 ring-1 ring-slate-700'
                }`}
                title="Anti-Cheat Tab/Window Switch Warnings"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Warnings: {Math.min(violationCount, 1)}/1</span>
              </span>

              <button
                type="button"
                onClick={() => setLang((prev) => (prev === 'en' ? 'hi' : 'en'))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-[11px] font-semibold text-cyan-300 hover:bg-slate-700 sm:px-3 sm:text-xs"
              >
                <Languages className="h-3.5 w-3.5" />
                <span className="hidden xs:inline sm:inline">{lang === 'en' ? 'EN' : 'HI'}</span>
              </button>

              <div
                className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold sm:gap-1.5 sm:px-3 sm:text-sm ${
                  remainingSeconds <= 300
                    ? 'bg-red-600 text-white animate-pulse'
                    : 'bg-blue-600 text-white'
                }`}
              >
                <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                {formatTimer(remainingSeconds)}
              </div>

              <button
                type="button"
                onClick={() => setMobilePaletteOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 lg:hidden"
                aria-label="Open Question Palette"
              >
                <LayoutGrid className="h-3.5 w-3.5 text-cyan-300" />
                <span>
                  {statusCounts.answered + statusCounts.answered_and_marked}/{questions.length}
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pb-0.5">
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {subjects.map((subj) => {
                const isActiveSubj = currentQuestion.subject === subj;
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => {
                      const targetIdx = questions.findIndex((q) => q.subject === subj);
                      if (targetIdx >= 0) commitTimeAndNavigate(targetIdx);
                    }}
                    className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1 text-xs font-semibold transition ${
                      isActiveSubj
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {subj}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-[11px] font-semibold">
              {(currentQuestion.sectionName || currentQuestion.section) && (
                <span className="rounded-md bg-slate-800 px-2.5 py-1 text-slate-200 ring-1 ring-slate-700">
                  {currentQuestion.sectionName || currentQuestion.section}
                </span>
              )}
              <span className="rounded-md bg-emerald-500/20 px-2.5 py-1 text-emerald-300 ring-1 ring-emerald-500/30">
                +{currentQuestion.marks ?? 4} /{' '}
                {(currentQuestion.negativeMarks ?? 1) > 0
                  ? `-${currentQuestion.negativeMarks ?? 1}`
                  : '0'}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Strike 1 Blocking Red Warning Modal */}
      {showStrike1Modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border-2 border-red-500 bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center gap-2.5 text-red-700">
              <AlertTriangle className="h-6 w-6 shrink-0 text-red-600" />
              <h2 className="text-lg font-extrabold">
                ⚠️ Warning 1 of 1 — Do Not Leave the Exam!
              </h2>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed mb-5">
              Tab or window switching is strictly prohibited. If you switch tabs, minimize the
              browser, or switch apps again, your exam will be{' '}
              <strong className="text-red-700">automatically submitted immediately</strong>.
            </p>
            <button
              type="button"
              onClick={() => {
                setShowStrike1Modal(false);
                if (
                  typeof document !== 'undefined' &&
                  !document.fullscreenElement &&
                  document.documentElement.requestFullscreen
                ) {
                  document.documentElement.requestFullscreen().catch(() => {});
                }
              }}
              className="w-full rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-red-700"
            >
              I Understand, Return to Exam
            </button>
          </div>
        </div>
      )}

      {/* Main Split Area */}
      <div className="mx-auto flex w-full max-w-7xl flex-1 min-h-0 overflow-hidden flex-col gap-3 p-2.5 sm:gap-4 sm:p-4 lg:flex-row">
        {/* Left Question Area */}
        <div className="flex min-w-0 min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-3.5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900">
                Question No. {currentIndex + 1}
              </span>
              <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 sm:text-xs">
                {currentQuestion.questionType}
              </span>
              {(currentQuestion.questionType === 'MCQ_MULTI' ||
                currentQuestion.questionType === 'MultiCorrect') && (
                <span className="rounded bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-700">
                  One or more correct
                </span>
              )}
            </div>
            <div className="text-xs font-semibold text-slate-600">
              Marks: <span className="text-emerald-600">+{currentQuestion.marks ?? 4}</span> | Negative:{' '}
              <span className="text-red-600">
                {(currentQuestion.negativeMarks ?? 1) > 0
                  ? `-${currentQuestion.negativeMarks ?? 1}`
                  : '0'}
              </span>
            </div>
          </div>

          <div className="flex-1 min-w-0 min-h-0 overflow-y-auto p-4 space-y-5 sm:p-6 sm:space-y-6">
            <div className="min-w-0 overflow-x-auto text-[15px] leading-relaxed text-slate-900 space-y-3 sm:text-base">
              <MathText text={qText} />
              {currentQuestion.questionImageUrl && (
                <div>
                  <ZoomableImage
                    src={currentQuestion.questionImageUrl}
                    alt="Question diagram"
                    className="max-h-60 sm:max-h-72"
                  />
                </div>
              )}
            </div>

            {/* Options or Virtual Numeric Keypad */}
            {currentQuestion.questionType === 'NUMERICAL' ? (
              <div className="mx-auto w-full max-w-xs space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:mx-0">
                <label className="block text-xs font-semibold uppercase text-slate-500">
                  Numerical Answer
                </label>
                <input
                  type="text"
                  readOnly
                  value={currentResponse ?? ''}
                  placeholder="Use keypad below"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-right font-mono text-lg font-bold text-slate-900"
                />
                <div className="grid grid-cols-3 gap-2">
                  {['7', '8', '9', '4', '5', '6', '1', '2', '3', '-', '0', '.'].map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleKeypadPress(key)}
                      className="rounded-xl border border-slate-300 bg-white py-3 text-base font-bold text-slate-800 hover:bg-cyan-50 active:bg-cyan-100 sm:py-2.5 sm:text-sm"
                    >
                      {key}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => handleKeypadPress('BACK')}
                    className="col-span-2 flex items-center justify-center gap-1 rounded-xl border border-amber-300 bg-amber-50 py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100 sm:py-2"
                  >
                    <Delete className="h-4 w-4" /> Backspace
                  </button>
                  <button
                    type="button"
                    onClick={() => handleKeypadPress('CLEAR')}
                    className="rounded-xl border border-red-300 bg-red-50 py-2.5 text-xs font-bold text-red-700 hover:bg-red-100 sm:py-2"
                  >
                    Clear
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {qOptions.map((opt, idx) => {
                  const label = String.fromCharCode(65 + idx);
                  const isMulti =
                    currentQuestion.questionType === 'MCQ_MULTI' ||
                    currentQuestion.questionType === 'MultiCorrect';
                  const selected = isMulti
                    ? Array.isArray(currentResponse) && currentResponse.includes(label)
                    : currentResponse === label;

                  const toggleOption = () => {
                    if (isMulti) {
                      const prevArr = Array.isArray(currentResponse) ? currentResponse : [];
                      const nextArr = prevArr.includes(label)
                        ? prevArr.filter((x) => x !== label)
                        : [...prevArr, label];
                      updateCurrentResponse(nextArr);
                    } else {
                      updateCurrentResponse(label);
                    }
                  };

                  return (
                    <label
                      key={label}
                      onClick={toggleOption}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                        selected
                          ? 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-500'
                          : 'border-slate-200 bg-white hover:border-cyan-300 hover:bg-slate-50'
                      }`}
                    >
                      {isMulti ? (
                        <span className="mt-0.5 flex shrink-0 items-center gap-2">
                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded-md border transition ${
                              selected
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-300 bg-white text-transparent'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </span>
                          <span className="text-xs font-bold text-slate-700">{label}.</span>
                        </span>
                      ) : (
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                            selected
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-300 bg-slate-100 text-slate-700'
                          }`}
                        >
                          {label}
                        </span>
                      )}
                      <div className="text-sm text-slate-800 pt-0.5 space-y-2">
                        {opt && <MathText text={opt} />}
                        {currentQuestion.optionImages?.[idx] && (
                          <div>
                            <ZoomableImage
                              src={currentQuestion.optionImages[idx]}
                              alt={`Option ${label}`}
                              className="max-h-36"
                            />
                          </div>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bottom Action Bar (Fixed) */}
          <div className="shrink-0 z-20 flex flex-col gap-2.5 border-t border-slate-200 bg-slate-50 px-3.5 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6 sm:py-4">
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <button
                type="button"
                onClick={handleSaveAndNext}
                className="col-span-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 active:scale-[0.99] sm:col-span-1 sm:py-2"
              >
                Save &amp; Next
              </button>
              <button
                type="button"
                onClick={handleMarkAndNext}
                className="rounded-xl bg-purple-600 px-3 py-2 text-xs font-semibold text-white hover:bg-purple-700 sm:px-4"
              >
                Mark &amp; Next
              </button>
              <button
                type="button"
                onClick={handleSaveAndMark}
                className="rounded-xl bg-amber-500 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-600 sm:px-4"
              >
                Save &amp; Mark
              </button>
              <button
                type="button"
                onClick={handleClearResponse}
                className="col-span-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:col-span-1"
              >
                Clear Response
              </button>
            </div>

            <button
              type="button"
              onClick={() => setConfirmSubmit(true)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:from-blue-700 hover:to-cyan-700 sm:w-auto sm:py-2"
            >
              <Send className="h-3.5 w-3.5" />
              Submit Test
            </button>
          </div>
        </div>

        {/* Desktop Right Sidebar: NTA Question Palette */}
        <aside className="hidden lg:flex w-80 shrink-0 min-h-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex-col gap-4">
          <div className="shrink-0">
            <h2 className="text-sm font-bold text-slate-900 mb-3">Question Palette</h2>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="h-5 w-5 rounded bg-slate-200 border border-slate-300 text-center leading-5 font-bold text-slate-700">
                  {statusCounts.not_visited}
                </span>
                <span className="text-slate-600">Not Visited</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-5 w-5 rounded bg-red-500 text-center leading-5 font-bold text-white">
                  {statusCounts.not_answered}
                </span>
                <span className="text-slate-600">Not Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-5 w-5 rounded bg-emerald-500 text-center leading-5 font-bold text-white">
                  {statusCounts.answered}
                </span>
                <span className="text-slate-600">Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-5 w-5 rounded bg-purple-600 text-center leading-5 font-bold text-white">
                  {statusCounts.marked_for_review}
                </span>
                <span className="text-slate-600">Marked</span>
              </div>
              <div className="col-span-2 flex items-center gap-2">
                <span className="relative h-5 w-5 rounded bg-purple-600 text-center leading-5 font-bold text-white">
                  {statusCounts.answered_and_marked}
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 border border-white" />
                </span>
                <span className="text-slate-600">Answered & Marked for Review</span>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col border-t border-slate-100 pt-4">
            <p className="shrink-0 mb-2.5 text-xs font-semibold uppercase text-slate-500">
              All Questions ({questions.length})
            </p>
            <div className="flex-1 min-h-0 overflow-y-auto pr-1 grid grid-cols-5 gap-2 content-start">
              {questions.map((q, idx) => {
                const st = answersMap[String(q._id)]?.status || 'not_visited';
                const isCurrent = idx === currentIndex;
                return (
                  <button
                    key={q._id}
                    type="button"
                    onClick={() => commitTimeAndNavigate(idx)}
                    className={`h-10 rounded-xl border text-xs font-bold transition ${
                      PALETTE_STYLES[st]
                    } ${isCurrent ? 'ring-2 ring-blue-600 ring-offset-2' : ''}`}
                  >
                    {idx + 1}
                    {st === 'answered_and_marked' && (
                      <span className="absolute -bottom-1 -right-1 h-3 w-3 rounded-full bg-emerald-400 border-2 border-white" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile / Tablet Question Palette Drawer */}
      {mobilePaletteOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/60 backdrop-blur-xs lg:hidden"
          onClick={() => setMobilePaletteOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-sm flex-col bg-white p-5 shadow-2xl overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Question Palette</h2>
                <p className="text-xs text-slate-500">Tap a question number to jump</p>
              </div>
              <button
                type="button"
                onClick={() => setMobilePaletteOpen(false)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                aria-label="Close palette"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs mb-5">
              <div className="flex items-center gap-2">
                <span className="h-5 w-5 rounded bg-slate-200 border border-slate-300 text-center leading-5 font-bold text-slate-700">
                  {statusCounts.not_visited}
                </span>
                <span className="text-slate-600">Not Visited</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-5 w-5 rounded bg-red-500 text-center leading-5 font-bold text-white">
                  {statusCounts.not_answered}
                </span>
                <span className="text-slate-600">Not Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-5 w-5 rounded bg-emerald-500 text-center leading-5 font-bold text-white">
                  {statusCounts.answered}
                </span>
                <span className="text-slate-600">Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-5 w-5 rounded bg-purple-600 text-center leading-5 font-bold text-white">
                  {statusCounts.marked_for_review}
                </span>
                <span className="text-slate-600">Marked</span>
              </div>
              <div className="col-span-2 flex items-center gap-2">
                <span className="relative h-5 w-5 rounded bg-purple-600 text-center leading-5 font-bold text-white">
                  {statusCounts.answered_and_marked}
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 border border-white" />
                </span>
                <span className="text-slate-600">Answered &amp; Marked for Review</span>
              </div>
            </div>

            <p className="mb-2.5 text-xs font-semibold uppercase text-slate-500">
              All Questions ({questions.length})
            </p>
            <div className="grid grid-cols-5 gap-2 pb-6">
              {questions.map((q, idx) => {
                const st = answersMap[String(q._id)]?.status || 'not_visited';
                const isCurrent = idx === currentIndex;
                return (
                  <button
                    key={q._id}
                    type="button"
                    onClick={() => {
                      commitTimeAndNavigate(idx);
                      setMobilePaletteOpen(false);
                    }}
                    className={`h-11 rounded-xl border text-xs font-bold transition ${
                      PALETTE_STYLES[st]
                    } ${isCurrent ? 'ring-2 ring-blue-600 ring-offset-2' : ''}`}
                  >
                    {idx + 1}
                    {st === 'answered_and_marked' && (
                      <span className="absolute -bottom-1 -right-1 h-3 w-3 rounded-full bg-emerald-400 border-2 border-white" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {confirmSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center gap-2.5 text-slate-900">
              <CheckCircle2 className="h-6 w-6 text-blue-600" />
              <h2 className="text-lg font-bold">Submit Exam?</h2>
            </div>
            <p className="text-sm text-slate-600 mb-4">
              Please review your attempt summary before final submission:
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-4 text-xs mb-5">
              <div>Answered: <strong>{statusCounts.answered + statusCounts.answered_and_marked}</strong></div>
              <div>Not Answered: <strong>{statusCounts.not_answered}</strong></div>
              <div>Marked for Review: <strong>{statusCounts.marked_for_review}</strong></div>
              <div>Not Visited: <strong>{statusCounts.not_visited}</strong></div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmSubmit(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Resume Exam
              </button>
              <button
                type="button"
                onClick={submitExam}
                disabled={submitting}
                className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Confirm Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
