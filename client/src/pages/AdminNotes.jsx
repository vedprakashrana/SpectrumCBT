import { useEffect, useState } from 'react';
import {
  BookOpen,
  Plus,
  Pencil,
  Trash2,
  Upload,
  FileText,
  ArrowUp,
  ArrowDown,
  X,
  Eye,
  EyeOff,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { ADMIN_NAV_ITEMS } from '../constants/adminNav';
import { apiRequest, getStoredToken, API_BASE_URL } from '../services/api';

const EXAMS = ['JEE Main', 'JEE Advanced', 'NEET'];
const SUBJECTS = ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'All Subjects'];
const NOTE_TAGS = ['Short Notes', 'Chapter Notes', 'Formula Sheet'];

export default function AdminNotes() {
  const [playlists, setPlaylists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Create / Edit Playlist Modal
  const [playlistModal, setPlaylistModal] = useState(null); // null | { mode: 'create' | 'edit', playlist? }
  const [playlistForm, setPlaylistForm] = useState({
    title: '',
    exam: 'JEE Main',
    subject: 'Physics',
    description: '',
    coverImage: '',
    accessType: 'free',
    price: '',
    isPublished: true,
  });
  const [modalError, setModalError] = useState('');
  const [savingPlaylist, setSavingPlaylist] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  // Upload PDF Modal
  const [uploadTarget, setUploadTarget] = useState(null); // playlist object
  const [pdfForm, setPdfForm] = useState({
    title: '',
    chapter: '',
    tag: 'Short Notes',
    isPreview: false,
    isPublished: true,
  });
  const [pdfFile, setPdfFile] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');

  const loadPlaylists = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/notes/admin/playlists');
      setPlaylists(data.playlists || []);
    } catch (err) {
      setError(err.message || 'Failed to load note playlists');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlaylists();
  }, []);

  const openCreatePlaylist = () => {
    setModalError('');
    setPlaylistForm({
      title: '',
      exam: 'JEE Main',
      subject: 'Physics',
      description: '',
      coverImage: '',
      accessType: 'free',
      price: '',
      isPublished: true,
    });
    setPlaylistModal({ mode: 'create' });
  };

  const openEditPlaylist = (pl) => {
    setModalError('');
    setPlaylistForm({
      title: pl.title,
      exam: pl.exam,
      subject: pl.subject,
      description: pl.description || '',
      coverImage: pl.coverImage || '',
      accessType: pl.accessType || 'free',
      price: pl.price ? String(pl.price) : '',
      isPublished: pl.isPublished !== false,
    });
    setPlaylistModal({ mode: 'edit', playlist: pl });
  };

  const handleCoverUpload = async (file) => {
    if (!file) return;
    setUploadingCover(true);
    setModalError('');
    try {
      const token = getStoredToken();
      const formData = new FormData();
      formData.append('image', file);
      const res = await fetch(`${API_BASE_URL}/admin/upload-image?folder=thumbnails`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || `Upload failed (${res.status})`);
      setPlaylistForm((prev) => ({ ...prev, coverImage: data.url || data.imageUrl || '' }));
    } catch (err) {
      setModalError(err.message || 'Failed to upload cover image');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSavePlaylist = async (e) => {
    e.preventDefault();
    if (!playlistForm.title.trim() || savingPlaylist) return;
    setSavingPlaylist(true);
    setModalError('');
    try {
      const payload = {
        ...playlistForm,
        price: playlistForm.accessType === 'paid' ? Number(playlistForm.price) || 0 : 0,
      };
      if (playlistModal.mode === 'create') {
        const data = await apiRequest('/notes/admin/playlists', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setPlaylists((prev) => [data.playlist, ...prev]);
        setNotice(`Created "${data.playlist.title}".`);
      } else {
        const data = await apiRequest(`/notes/admin/playlists/${playlistModal.playlist._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setPlaylists((prev) =>
          prev.map((p) => (p._id === data.playlist._id ? data.playlist : p))
        );
        setNotice(`Updated "${data.playlist.title}".`);
      }
      setPlaylistModal(null);
    } catch (err) {
      setModalError(err.message || 'Failed to save playlist');
    } finally {
      setSavingPlaylist(false);
    }
  };

  const handleTogglePublish = async (pl) => {
    setError('');
    try {
      const data = await apiRequest(`/notes/admin/playlists/${pl._id}`, {
        method: 'PUT',
        body: JSON.stringify({ isPublished: !pl.isPublished }),
      });
      setPlaylists((prev) =>
        prev.map((p) => (p._id === data.playlist._id ? data.playlist : p))
      );
    } catch (err) {
      setError(err.message || 'Failed to toggle playlist visibility');
    }
  };

  const handleDeletePlaylist = async (pl) => {
    if (!window.confirm(`Delete notes playlist "${pl.title}" and all its PDF chapters?`)) return;
    setError('');
    try {
      await apiRequest(`/notes/admin/playlists/${pl._id}`, { method: 'DELETE' });
      setPlaylists((prev) => prev.filter((p) => p._id !== pl._id));
    } catch (err) {
      setError(err.message || 'Failed to delete playlist');
    }
  };

  const openUploadModal = (pl) => {
    setUploadTarget(pl);
    setPdfForm({
      title: '',
      chapter: '',
      tag: 'Short Notes',
      isPreview: false,
      isPublished: true,
    });
    setPdfFile(null);
    setUploadError('');
    setUploadProgress('');
  };

  const handlePdfSelect = (file) => {
    setUploadError('');
    if (!file) {
      setPdfFile(null);
      return;
    }
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setUploadError('Only PDF files (.pdf) are allowed.');
      setPdfFile(null);
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setUploadError('PDF file size must be 25 MB or less.');
      setPdfFile(null);
      return;
    }
    setPdfFile(file);
  };

  const handleUploadPdf = async (e) => {
    e.preventDefault();
    if (!uploadTarget || uploadingPdf) return;
    if (!pdfFile) {
      setUploadError('Please select a PDF file.');
      return;
    }
    setUploadingPdf(true);
    setUploadError('');
    setUploadProgress('Validating PDF and uploading privately to Cloudinary...');
    try {
      const token = getStoredToken();
      const formData = new FormData();
      formData.append('pdf', pdfFile);
      formData.append('title', pdfForm.title.trim());
      formData.append('chapter', pdfForm.chapter.trim());
      formData.append('tag', pdfForm.tag);
      formData.append('isPreview', String(pdfForm.isPreview));
      formData.append('isPublished', String(pdfForm.isPublished));

      const res = await fetch(`${API_BASE_URL}/notes/admin/playlists/${uploadTarget._id}/notes`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || `Upload failed (${res.status})`);
      }

      setPlaylists((prev) =>
        prev.map((p) =>
          p._id === uploadTarget._id
            ? { ...p, notes: [...(p.notes || []), data.note] }
            : p
        )
      );
      setNotice(`Uploaded "${data.note.title}" (${data.note.pageCount} pages).`);
      setUploadTarget(null);
    } catch (err) {
      setUploadError(err.message || 'Failed to upload PDF');
    } finally {
      setUploadingPdf(false);
      setUploadProgress('');
    }
  };

  const handleReorderNote = async (pl, idx, dir) => {
    const items = [...(pl.notes || [])];
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    const [moved] = items.splice(idx, 1);
    items.splice(targetIdx, 0, moved);
    const noteIds = items.map((n) => n._id);

    try {
      const data = await apiRequest(`/notes/admin/playlists/${pl._id}/reorder`, {
        method: 'PUT',
        body: JSON.stringify({ noteIds }),
      });
      setPlaylists((prev) =>
        prev.map((p) => (p._id === pl._id ? { ...p, notes: data.notes } : p))
      );
    } catch (err) {
      setError(err.message || 'Failed to reorder notes');
    }
  };

  const handleUpdateNoteField = async (plId, noteId, patch) => {
    try {
      const data = await apiRequest(`/notes/admin/notes/${noteId}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      setPlaylists((prev) =>
        prev.map((p) =>
          p._id === plId
            ? {
                ...p,
                notes: (p.notes || []).map((n) => (n._id === noteId ? data.note : n)),
              }
            : p
        )
      );
    } catch (err) {
      setError(err.message || 'Failed to update note');
    }
  };

  const handleDeleteNote = async (plId, note) => {
    if (!window.confirm(`Delete "${note.title}"?`)) return;
    try {
      await apiRequest(`/notes/admin/notes/${note._id}`, { method: 'DELETE' });
      setPlaylists((prev) =>
        prev.map((p) =>
          p._id === plId
            ? { ...p, notes: (p.notes || []).filter((n) => n._id !== note._id) }
            : p
        )
      );
    } catch (err) {
      setError(err.message || 'Failed to delete note');
    }
  };

  return (
    <DashboardLayout
      title="Notes Manager"
      subtitle="Upload Chapter-wise Short Notes, Formula Sheets & Playlists (Protected Cloudinary Delivery)"
      navItems={ADMIN_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="rounded p-1 hover:bg-blue-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <BookOpen className="h-4 w-4 text-blue-600" />
          <span>{playlists.length} Notes Playlist(s)</span>
        </div>
        <button
          type="button"
          onClick={openCreatePlaylist}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:from-blue-700 hover:to-cyan-700"
        >
          <Plus className="h-4 w-4" />
          Create Notes Playlist
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading notes playlists...
        </div>
      ) : playlists.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="mb-3 text-sm text-slate-500">No notes playlists created yet.</p>
          <button
            type="button"
            onClick={openCreatePlaylist}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            Create First Notes Playlist
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {playlists.map((pl) => {
            const notes = pl.notes || [];
            return (
              <div
                key={pl._id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div>
                  {pl.coverImage && (
                    <div className="mb-3 aspect-video overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                      <img src={pl.coverImage} alt={pl.title} className="h-full w-full object-cover" />
                    </div>
                  )}

                  <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-inset ring-blue-200">
                        {pl.exam}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {pl.subject}
                      </span>
                      {pl.accessType === 'paid' ? (
                        <span className="rounded-full bg-blue-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                          ₹{pl.price || 0}
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                          FREE
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleTogglePublish(pl)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          pl.isPublished
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                            : 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200'
                        }`}
                      >
                        {pl.isPublished ? 'Published' : 'Draft'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditPlaylist(pl)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                        title="Edit Playlist"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePlaylist(pl)}
                        className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                        title="Delete Playlist"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <h3 className="text-base font-bold text-slate-900">{pl.title}</h3>
                  {pl.description && (
                    <p className="mt-1 text-xs text-slate-500">{pl.description}</p>
                  )}

                  <div className="mt-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500">
                        Chapters / PDFs ({notes.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => openUploadModal(pl)}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        <Upload className="h-3 w-3" />
                        Upload PDF
                      </button>
                    </div>

                    {notes.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">
                        No PDFs uploaded yet.
                      </div>
                    ) : (
                      <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                        {notes.map((n, idx) => (
                          <div
                            key={n._id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-semibold text-slate-800">
                                {idx + 1}. {n.title}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {n.chapter} • {n.pageCount} pages
                              </p>
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              <select
                                value={n.tag}
                                onChange={(e) =>
                                  handleUpdateNoteField(pl._id, n._id, { tag: e.target.value })
                                }
                                className="rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-[10px] font-semibold text-slate-700"
                              >
                                {NOTE_TAGS.map((tg) => (
                                  <option key={tg} value={tg}>
                                    {tg}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateNoteField(pl._id, n._id, {
                                    isPreview: !n.isPreview,
                                  })
                                }
                                className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                                  n.isPreview
                                    ? 'bg-cyan-100 text-cyan-800'
                                    : 'bg-slate-200/70 text-slate-600'
                                }`}
                                title="Toggle Free Preview"
                              >
                                {n.isPreview ? 'Preview' : 'Locked'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateNoteField(pl._id, n._id, {
                                    isPublished: !n.isPublished,
                                  })
                                }
                                className="rounded p-1 text-slate-500 hover:bg-white"
                                title={n.isPublished ? 'Hide Chapter' : 'Publish Chapter'}
                              >
                                {n.isPublished ? (
                                  <Eye className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                  <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleReorderNote(pl, idx, -1)}
                                className="rounded p-1 text-slate-500 hover:bg-white disabled:opacity-30"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === notes.length - 1}
                                onClick={() => handleReorderNote(pl, idx, 1)}
                                className="rounded p-1 text-slate-500 hover:bg-white disabled:opacity-30"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteNote(pl._id, n)}
                                className="rounded p-1 text-red-500 hover:bg-white"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Playlist Modal */}
      {playlistModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSavePlaylist}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {playlistModal.mode === 'create'
                  ? 'Create Notes Playlist'
                  : 'Edit Notes Playlist'}
              </h2>
              <button
                type="button"
                onClick={() => setPlaylistModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              {modalError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {modalError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Cover Image (16:9, Cloudinary)
                </label>
                {playlistForm.coverImage ? (
                  <div className="relative aspect-video overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                    <img
                      src={playlistForm.coverImage}
                      alt="Cover preview"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPlaylistForm({ ...playlistForm, coverImage: '' })}
                      className="absolute right-2 top-2 rounded-lg bg-slate-900/75 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-600"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-center hover:border-blue-400 hover:bg-blue-50/40">
                    <Upload className="mb-1 h-5 w-5 text-blue-600" />
                    <span className="text-xs font-semibold text-slate-700">
                      {uploadingCover ? 'Uploading to Cloudinary...' : 'Upload Cover Image'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingCover}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        handleCoverUpload(file);
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Title</label>
                <input
                  type="text"
                  required
                  value={playlistForm.title}
                  onChange={(e) => setPlaylistForm({ ...playlistForm, title: e.target.value })}
                  placeholder="e.g., JEE Main Physics Short Notes & Formula Sheets"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Exam</label>
                  <select
                    value={playlistForm.exam}
                    onChange={(e) => setPlaylistForm({ ...playlistForm, exam: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    {EXAMS.map((ex) => (
                      <option key={ex} value={ex}>
                        {ex}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Subject</label>
                  <select
                    value={playlistForm.subject}
                    onChange={(e) => setPlaylistForm({ ...playlistForm, subject: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    {SUBJECTS.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Access Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: 'free', label: 'Free' },
                    { value: 'paid', label: 'Paid (₹)' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPlaylistForm({ ...playlistForm, accessType: opt.value })}
                      className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                        playlistForm.accessType === opt.value
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {playlistForm.accessType === 'paid' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Price (₹ INR)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={playlistForm.price}
                    onChange={(e) => setPlaylistForm({ ...playlistForm, price: e.target.value })}
                    placeholder="199"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={playlistForm.description}
                  onChange={(e) =>
                    setPlaylistForm({ ...playlistForm, description: e.target.value })
                  }
                  placeholder="Optional summary..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={playlistForm.isPublished}
                  onChange={(e) =>
                    setPlaylistForm({ ...playlistForm, isPublished: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                Publish immediately to Student Portal
              </label>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPlaylistModal(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPlaylist || uploadingCover}
                className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
              >
                {savingPlaylist ? 'Saving...' : 'Save Playlist'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Upload PDF Modal */}
      {uploadTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleUploadPdf}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Upload Chapter PDF</h2>
                <p className="text-xs text-slate-500">{uploadTarget.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setUploadTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3.5">
              {uploadError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {uploadError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Title</label>
                <input
                  type="text"
                  required
                  value={pdfForm.title}
                  onChange={(e) => setPdfForm({ ...pdfForm, title: e.target.value })}
                  placeholder="e.g., Electrostatics Formula Sheet"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Chapter</label>
                  <input
                    type="text"
                    required
                    value={pdfForm.chapter}
                    onChange={(e) => setPdfForm({ ...pdfForm, chapter: e.target.value })}
                    placeholder="Electrostatics"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Tag</label>
                  <select
                    value={pdfForm.tag}
                    onChange={(e) => setPdfForm({ ...pdfForm, tag: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    {NOTE_TAGS.map((tg) => (
                      <option key={tg} value={tg}>
                        {tg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  PDF File (Max 25 MB, Private Cloudinary Delivery)
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-center hover:border-blue-400">
                  <FileText className="mb-1 h-5 w-5 text-blue-600" />
                  <span className="text-xs font-semibold text-slate-700">
                    {pdfFile ? pdfFile.name : 'Click to select PDF'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    disabled={uploadingPdf}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      handlePdfSelect(f);
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={pdfForm.isPreview}
                  onChange={(e) => setPdfForm({ ...pdfForm, isPreview: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                Allow as Free Preview (for paid playlists)
              </label>

              {uploadProgress && (
                <p className="text-xs font-medium text-blue-700">{uploadProgress}</p>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={uploadingPdf}
                onClick={() => setUploadTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploadingPdf}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {uploadingPdf ? 'Uploading...' : 'Upload PDF'}
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardLayout>
  );
}
