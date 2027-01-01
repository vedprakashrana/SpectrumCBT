import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Lock,
  CheckCircle2,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  FileText,
  Sparkles,
  X,
  Eye,
  PanelLeft,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { STUDENT_NAV_ITEMS } from '../constants/studentNav';
import { useAuth } from '../context/AuthContext';
import { apiRequest, getStoredToken, API_BASE_URL } from '../services/api';

function LazyNoteThumbnail({ noteId, pageNo, isActive, watermarkLabel, onSelect }) {
  const cardRef = useRef(null);
  const [shouldLoad, setShouldLoad] = useState(false);
  const [thumbUrl, setThumbUrl] = useState('');

  useEffect(() => {
    const el = cardRef.current;
    if (!el || shouldLoad) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '120px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldLoad]);

  useEffect(() => {
    if (!shouldLoad) return undefined;
    let active = true;
    let objUrl = '';
    const token = getStoredToken();
    fetch(`${API_BASE_URL}/notes/${noteId}/pages/${pageNo}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active || !blob) return;
        objUrl = URL.createObjectURL(blob);
        setThumbUrl(objUrl);
      })
      .catch(() => {});

    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [shouldLoad, noteId, pageNo]);

  useEffect(() => {
    if (isActive && cardRef.current) {
      cardRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [isActive]);

  return (
    <button
      ref={cardRef}
      type="button"
      onClick={() => onSelect(pageNo)}
      onContextMenu={(e) => e.preventDefault()}
      className={`group relative w-full select-none overflow-hidden rounded-lg border p-1.5 text-left transition ${
        isActive
          ? 'border-cyan-400 bg-slate-800 ring-2 ring-cyan-400/40'
          : 'border-slate-700/80 bg-slate-900 hover:border-slate-500'
      }`}
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded bg-white">
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={`Thumbnail ${pageNo}`}
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            className="pointer-events-none h-full w-full object-cover select-none"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-800 text-[10px] font-semibold text-slate-400">
            {shouldLoad ? 'Loading...' : `Page ${pageNo}`}
          </div>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-20"
        >
          <span className="-rotate-25 truncate px-1 text-[8px] font-bold text-slate-900">
            {watermarkLabel}
          </span>
        </div>
      </div>
      <div className="mt-1 flex items-center justify-between px-0.5 text-[10px] font-semibold">
        <span className={isActive ? 'text-cyan-300' : 'text-slate-400'}>Page {pageNo}</span>
      </div>
    </button>
  );
}

export default function StudentNotes() {
  const { user } = useAuth();
  const [playlists, setPlaylists] = useState([]);
  const [accessFilter, setAccessFilter] = useState('all'); // 'all' | 'free' | 'paid'
  const [examFilter, setExamFilter] = useState(''); // '' | 'JEE Main' | 'JEE Advanced' | 'NEET'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  const [selectedPlaylist, setSelectedPlaylist] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [loadingChapters, setLoadingChapters] = useState(false);

  const [enrollingId, setEnrollingId] = useState(null);
  const [payingId, setPayingId] = useState(null);

  // Anti-leak Page-by-Page Viewer state
  const [viewerNote, setViewerNote] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(1);
  const [showThumbnails, setShowThumbnails] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : false
  );
  const [pageBlobUrl, setPageBlobUrl] = useState('');
  const [loadingPage, setLoadingPage] = useState(false);
  const [pageError, setPageError] = useState('');

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  useEffect(() => {
    if (!viewerNote) return undefined;
    const handleKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        setCurrentPage((p) => Math.max(1, p - 1));
      } else if (e.key === 'ArrowRight') {
        setCurrentPage((p) => Math.min(viewerNote.pageCount, p + 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewerNote]);

  const commitPageJump = () => {
    if (!viewerNote) return;
    const trimmed = String(pageInput).trim();
    if (!trimmed) {
      setPageInput(String(currentPage));
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setPageInput(String(currentPage));
      return;
    }
    const clamped = Math.min(Math.max(1, Math.trunc(parsed)), viewerNote.pageCount);
    setCurrentPage(clamped);
    setPageInput(String(clamped));
  };

  const loadPlaylists = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/notes/playlists');
      setPlaylists(data.playlists || []);
    } catch (err) {
      setError(err.message || 'Failed to load notes playlists');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlaylists();
  }, []);

  // Android WebView FLAG_SECURE hook when viewer is open
  useEffect(() => {
    if (viewerNote) {
      // Android APK WebView JS bridge hook: enable FLAG_SECURE on notes viewer
      if (window.SpectrumAndroid?.setSecureScreen) {
        window.SpectrumAndroid.setSecureScreen(true);
      }
    }
    return () => {
      if (window.SpectrumAndroid?.setSecureScreen) {
        window.SpectrumAndroid.setSecureScreen(false);
      }
    };
  }, [viewerNote]);

  // Fetch authenticated page image as in-memory Blob URL (never exposing direct storage URLs)
  useEffect(() => {
    if (!viewerNote) return;
    let active = true;
    let objectUrl = '';

    setLoadingPage(true);
    setPageError('');

    const token = getStoredToken();
    fetch(`${API_BASE_URL}/notes/${viewerNote._id}/pages/${currentPage}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.message || `Failed to load page (${res.status})`);
        }
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setPageBlobUrl(objectUrl);
      })
      .catch((err) => {
        if (active) setPageError(err.message || 'Unable to load note page');
      })
      .finally(() => {
        if (active) setLoadingPage(false);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [viewerNote, currentPage]);

  const openPlaylist = async (pl) => {
    setLoadingChapters(true);
    setError('');
    try {
      const data = await apiRequest(`/notes/playlists/${pl._id}`);
      setSelectedPlaylist(data.playlist);
      setChapters(data.notes || []);
    } catch (err) {
      setError(err.message || 'Failed to open playlist');
    } finally {
      setLoadingChapters(false);
    }
  };

  const handleEnrollFree = async (pl) => {
    if (enrollingId) return;
    setEnrollingId(pl._id);
    setError('');
    try {
      await apiRequest(`/notes/playlists/${pl._id}/enroll`, { method: 'POST' });
      setPlaylists((prev) =>
        prev.map((p) =>
          p._id === pl._id ? { ...p, isEnrolled: true, enrollmentStatus: 'enrolled' } : p
        )
      );
      setToast({ type: 'success', message: `Enrolled in "${pl.title}".` });
    } catch (err) {
      setError(err.message || 'Failed to enroll');
    } finally {
      setEnrollingId(null);
    }
  };

  const handleRazorpayPay = async (pl) => {
    if (!pl || payingId) return;
    setPayingId(pl._id);
    setToast(null);
    try {
      const orderData = await apiRequest('/payments/razorpay/create-order', {
        method: 'POST',
        body: JSON.stringify({ notePlaylistId: pl._id }),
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
        description: pl.title,
        order_id: orderData.orderId,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
        },
        theme: { color: '#2563eb' },
        modal: {
          ondismiss: () => {
            setPayingId(null);
            apiRequest('/payments/razorpay/cancel', {
              method: 'POST',
              body: JSON.stringify({
                orderId: orderData.orderId,
                status: 'CANCELLED',
                reason: 'Checkout closed by student',
              }),
            }).catch(() => {});
            setToast({ type: 'error', message: 'Payment cancelled. You can retry anytime.' });
          },
        },
        handler: async (response) => {
          try {
            await apiRequest('/payments/razorpay/verify', {
              method: 'POST',
              body: JSON.stringify({
                ...response,
                notePlaylistId: pl._id,
              }),
            });
            await loadPlaylists();
            setToast({
              type: 'success',
              message: `Payment successful! "${pl.title}" notes unlocked.`,
            });
          } catch (err) {
            const refreshed = await apiRequest('/notes/playlists').catch(() => null);
            const unlocked = refreshed?.playlists?.find((p) => p._id === pl._id && p.isEnrolled);
            if (unlocked) {
              setPlaylists(refreshed.playlists);
              setToast({
                type: 'success',
                message: `Payment confirmed! "${pl.title}" notes unlocked.`,
              });
              return;
            }
            setToast({ type: 'error', message: err.message || 'Payment verification failed' });
          } finally {
            setPayingId(null);
          }
        },
      });
      rzp.on('payment.failed', (resp) => {
        setPayingId(null);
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
      });
      rzp.open();
    } catch (err) {
      setPayingId(null);
      setToast({ type: 'error', message: err.message || 'Unable to start Razorpay checkout' });
    }
  };

  const filteredPlaylists = useMemo(() => {
    return playlists.filter((pl) => {
      if (accessFilter === 'free' && pl.accessType !== 'free') return false;
      if (accessFilter === 'paid' && pl.accessType !== 'paid') return false;
      if (examFilter && pl.exam !== examFilter) return false;
      return true;
    });
  }, [playlists, accessFilter, examFilter]);

  const watermarkText = `${user?.name || 'Student'} • ${user?.email || user?._id || ''} • ${new Date().toLocaleDateString('en-IN')}`;

  return (
    <DashboardLayout
      title="Short Notes & Formula Sheets"
      subtitle="Chapter-wise JEE & NEET Revision Notes — Spectrum Career Institute, Giridih"
      navItems={STUDENT_NAV_ITEMS}
    >
      {/* Hide entire page on Print */}
      <style>{`@media print { body { display: none !important; } }`}</style>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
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

      {!selectedPlaylist ? (
        <>
          {/* Filter Bar */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
              {[
                { id: 'all', label: `All (${playlists.length})` },
                {
                  id: 'free',
                  label: `Free (${playlists.filter((p) => p.accessType === 'free').length})`,
                },
                {
                  id: 'paid',
                  label: `Paid (${playlists.filter((p) => p.accessType === 'paid').length})`,
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAccessFilter(tab.id)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                    accessFilter === tab.id
                      ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'All Exams', value: '' },
                { label: 'JEE Main', value: 'JEE Main' },
                { label: 'JEE Advanced', value: 'JEE Advanced' },
                { label: 'NEET', value: 'NEET' },
              ].map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => setExamFilter(ex.value)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                    examFilter === ex.value
                      ? 'bg-[#0f3460] text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Loading notes playlists...
            </div>
          ) : filteredPlaylists.length === 0 ? (
            <div className="rounded-xl border border-dashed border-cyan-300 bg-white p-10 text-center text-sm text-slate-500">
              No notes playlists available right now. Spectrum Career Institute faculty will upload notes soon.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {filteredPlaylists.map((pl) => {
                const isPaid = pl.accessType === 'paid';
                const isEnrolled = Boolean(pl.isEnrolled);
                const isPending = pl.enrollmentStatus === 'pending_verification';

                return (
                  <div
                    key={pl._id}
                    className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all hover:border-blue-300 hover:shadow-md"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-gradient-to-br from-slate-900 via-blue-950 to-cyan-900">
                      {pl.coverImage ? (
                        <img
                          src={pl.coverImage}
                          alt={pl.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center px-4 text-center text-white/90">
                          <BookOpen className="mb-1.5 h-8 w-8 text-cyan-300" />
                          <span className="text-xs font-bold uppercase tracking-wide text-cyan-200">
                            {pl.exam} • {pl.subject}
                          </span>
                        </div>
                      )}

                      <div className="absolute right-3 top-3 flex items-center gap-1.5">
                        {isEnrolled && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/95 px-2.5 py-0.5 text-[11px] font-bold text-white">
                            <CheckCircle2 className="h-3 w-3" />
                            Enrolled
                          </span>
                        )}
                        {isPaid ? (
                          <span className="rounded-full bg-slate-900/90 px-2.5 py-0.5 text-[11px] font-bold text-white">
                            ₹{pl.price || 0}
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-500/95 px-2.5 py-0.5 text-[11px] font-bold text-white">
                            FREE
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-3 p-5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-inset ring-blue-200">
                          {pl.exam}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          {pl.subject}
                        </span>
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-slate-900">{pl.title}</h3>
                        {pl.description && (
                          <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                            {pl.description}
                          </p>
                        )}
                      </div>
                      <p className="text-xs font-medium text-slate-600">
                        {pl.noteCount || 0} Chapters • {pl.totalPages || 0} Pages
                      </p>
                    </div>

                    <div className="border-t border-blue-100 bg-blue-50/80 p-3.5">
                      {isEnrolled ? (
                        <button
                          type="button"
                          onClick={() => openPlaylist(pl)}
                          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          <BookOpen className="h-4 w-4" />
                          Enrolled • Open Notes
                        </button>
                      ) : isPending ? (
                        <button
                          type="button"
                          disabled
                          className="w-full cursor-not-allowed rounded-lg bg-amber-100 py-2.5 text-xs font-bold text-amber-800"
                        >
                          Verification Pending
                        </button>
                      ) : isPaid ? (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={payingId === pl._id}
                            onClick={() => handleRazorpayPay(pl)}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-600 py-2.5 text-xs font-bold text-white hover:from-blue-700 hover:to-cyan-700 disabled:opacity-60"
                          >
                            <Lock className="h-3.5 w-3.5" />
                            {payingId === pl._id
                              ? 'Opening Checkout...'
                              : pl.enrollmentStatus === 'failed' ||
                                  pl.enrollmentStatus === 'cancelled'
                                ? `Retry — ₹${pl.price || 0}`
                                : `Enroll / Unlock — ₹${pl.price || 0}`}
                          </button>
                          <button
                            type="button"
                            onClick={() => openPlaylist(pl)}
                            className="rounded-lg border border-blue-200 bg-white px-3 py-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                            title="View chapters & free previews"
                          >
                            Preview
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={enrollingId === pl._id}
                          onClick={() => handleEnrollFree(pl)}
                          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {enrollingId === pl._id ? 'Enrolling...' : 'Enroll Free'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Playlist Chapters List */
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <button
              type="button"
              onClick={() => setSelectedPlaylist(null)}
              className="mb-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Notes Playlists
            </button>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">{selectedPlaylist.title}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {selectedPlaylist.exam} • {selectedPlaylist.subject} • {chapters.length} Chapters
                </p>
              </div>
              {selectedPlaylist.accessType === 'paid' && !selectedPlaylist.isEnrolled && (
                <button
                  type="button"
                  disabled={payingId === selectedPlaylist._id}
                  onClick={() => handleRazorpayPay(selectedPlaylist)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Unlock All Chapters — ₹{selectedPlaylist.price || 0}
                </button>
              )}
            </div>
          </div>

          {loadingChapters ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading chapters...
            </div>
          ) : chapters.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No chapters published in this playlist yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {chapters.map((ch, idx) => {
                const canRead = selectedPlaylist.isEnrolled || ch.isPreview;
                return (
                  <div
                    key={ch._id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <div className="min-w-0">
                      <div className="mb-1 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                          {ch.tag}
                        </span>
                        {ch.isPreview && !selectedPlaylist.isEnrolled && (
                          <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-[10px] font-bold text-cyan-800">
                            Free Preview
                          </span>
                        )}
                      </div>
                      <p className="truncate text-sm font-bold text-slate-900">
                        {idx + 1}. {ch.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {ch.chapter} • {ch.pageCount} pages
                      </p>
                    </div>

                    {canRead ? (
                      <button
                        type="button"
                        onClick={() => {
                          setViewerNote(ch);
                          setCurrentPage(1);
                          setZoom(1);
                          setShowThumbnails(
                            typeof window !== 'undefined' ? window.innerWidth >= 768 : false
                          );
                          setPageBlobUrl('');
                        }}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Read
                      </button>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-500">
                        <Lock className="h-3.5 w-3.5" />
                        Locked
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Anti-Leak Page-by-Page Notes Viewer Modal */}
      {viewerNote && (
        <div
          onContextMenu={(e) => e.preventDefault()}
          className="fixed inset-0 z-50 flex select-none flex-col bg-slate-950 text-white"
        >
          {/* Top Viewer Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowThumbnails((s) => !s)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                  showThumbnails
                    ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-300'
                    : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
                title="Toggle Page Thumbnails"
              >
                <PanelLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Thumbnails</span>
              </button>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">{viewerNote.title}</p>
                <p className="text-[11px] text-slate-400">
                  {viewerNote.chapter} • {viewerNote.tag}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-800 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(1)))}
                  className="rounded p-1.5 hover:bg-slate-700"
                  title="Zoom Out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="px-2 font-semibold">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.2).toFixed(1)))}
                  className="rounded p-1.5 hover:bg-slate-700"
                  title="Zoom In"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="rounded p-1.5 hover:bg-slate-700"
                  title="Reset Zoom"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setViewerNote(null)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700"
              >
                <X className="h-4 w-4" />
                Close
              </button>
            </div>
          </div>

          {/* Body: Collapsible Thumbnail Sidebar + Protected Page Canvas */}
          <div className="relative flex flex-1 overflow-hidden">
            {showThumbnails && (
              <>
                {/* Mobile backdrop */}
                <div
                  onClick={() => setShowThumbnails(false)}
                  className="fixed inset-0 top-14 z-10 bg-black/50 md:hidden"
                />
                <aside className="absolute inset-y-0 left-0 z-20 flex w-44 shrink-0 flex-col border-r border-slate-800 bg-slate-950/95 md:static">
                  <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2 text-[11px] font-semibold text-slate-400">
                    <span>Pages ({viewerNote.pageCount})</span>
                    <button
                      type="button"
                      onClick={() => setShowThumbnails(false)}
                      className="rounded p-0.5 hover:bg-slate-800 md:hidden"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
                    {Array.from({ length: viewerNote.pageCount }, (_, i) => i + 1).map((pNo) => (
                      <LazyNoteThumbnail
                        key={`${viewerNote._id}-${pNo}`}
                        noteId={viewerNote._id}
                        pageNo={pNo}
                        isActive={currentPage === pNo}
                        watermarkLabel={user?.name || 'Spectrum CBT'}
                        onSelect={(targetPage) => {
                          setCurrentPage(targetPage);
                          if (typeof window !== 'undefined' && window.innerWidth < 768) {
                            setShowThumbnails(false);
                          }
                        }}
                      />
                    ))}
                  </div>
                </aside>
              </>
            )}

            {/* Protected Page Canvas Area */}
            <div className="relative flex-1 overflow-auto bg-slate-900/95 p-3 sm:p-6">
              <div className="mx-auto flex min-h-full max-w-4xl items-center justify-center">
                {loadingPage ? (
                  <div className="flex flex-col items-center gap-2 text-xs text-slate-400">
                    <FileText className="h-8 w-8 animate-pulse text-cyan-400" />
                    Rendering protected page {currentPage}...
                  </div>
                ) : pageError ? (
                  <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-5 py-4 text-sm text-red-200">
                    {pageError}
                  </div>
                ) : (
                  <div
                    className="relative overflow-hidden rounded-lg bg-white shadow-2xl"
                    style={{ width: `${Math.round(zoom * 100)}%`, maxWidth: '100%' }}
                  >
                    <img
                      src={pageBlobUrl}
                      alt={`Page ${currentPage}`}
                      draggable={false}
                      onDragStart={(e) => e.preventDefault()}
                      className="pointer-events-none block h-auto w-full select-none"
                    />
                    {/* Tiled Dynamic Student Watermark */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 grid grid-cols-2 gap-8 overflow-hidden p-4 opacity-20 sm:grid-cols-3"
                    >
                      {Array.from({ length: 12 }).map((_, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-center -rotate-25 text-center text-[10px] font-bold text-slate-800 sm:text-xs"
                        >
                          {watermarkText}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Page Navigation */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 border-t border-slate-800 bg-slate-900 px-4 py-2.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Prev
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitPageJump();
              }}
              className="inline-flex items-center gap-1.5"
            >
              <input
                type="number"
                min={1}
                max={viewerNote.pageCount}
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={commitPageJump}
                aria-label="Jump to page"
                className="w-14 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-center text-xs font-semibold text-white focus:border-cyan-400 focus:outline-none"
              />
              <span className="text-xs font-semibold text-slate-300">
                / {viewerNote.pageCount}
              </span>
              <button
                type="submit"
                className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-cyan-300 hover:bg-slate-700"
              >
                Go
              </button>
            </form>

            <button
              type="button"
              disabled={currentPage >= viewerNote.pageCount}
              onClick={() => setCurrentPage((p) => Math.min(viewerNote.pageCount, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
