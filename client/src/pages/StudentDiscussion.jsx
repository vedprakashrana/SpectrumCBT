import { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  Search,
  ThumbsUp,
  MessageSquare,
  CheckCircle2,
  Trash2,
  ImagePlus,
  X,
  Send,
  Loader2,
  Clock,
  Bot,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import MathText from '../components/MathText';
import { STUDENT_NAV_ITEMS } from '../constants/studentNav';
import { useAuth } from '../context/AuthContext';
import { apiRequest, getStoredToken } from '../services/api';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export default function StudentDiscussion() {
  const { user } = useAuth();

  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [examFilter, setExamFilter] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [search, setSearch] = useState('');

  // Post a Doubt modal
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [exam, setExam] = useState(user?.targetExam || 'JEE_MAIN');
  const [subject, setSubject] = useState('Physics');
  const [chapter, setChapter] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [creating, setCreating] = useState(false);

  // Thread Detail modal
  const [activeThread, setActiveThread] = useState(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyImage, setReplyImage] = useState(null);
  const [replyPreview, setReplyPreview] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [aiReply, setAiReply] = useState('');
  const [askingAi, setAskingAi] = useState(false);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (examFilter) params.set('exam', examFilter);
      if (subjectFilter) params.set('subject', subjectFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (sortBy) params.set('sort', sortBy);
      if (search.trim()) params.set('search', search.trim());

      const data = await apiRequest(`/discussions?${params.toString()}`);
      setPosts(data.posts || []);
    } catch (err) {
      setError(err.message || 'Failed to load discussions');
    } finally {
      setLoading(false);
    }
  }, [examFilter, subjectFilter, statusFilter, sortBy, search]);

  useEffect(() => {
    loadPosts();
  }, [examFilter, subjectFilter, statusFilter, sortBy]);

  const handleCreatePost = async (e) => {
    e.preventDefault();
    setCreating(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('title', title);
      formData.append('description', description);
      formData.append('exam', exam);
      formData.append('subject', subject);
      formData.append('chapter', chapter);
      if (imageFile) formData.append('image', imageFile);

      const token = getStoredToken();
      const response = await fetch(`${API_BASE_URL}/discussions`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Failed to post doubt');

      setCreateOpen(false);
      setTitle('');
      setDescription('');
      setChapter('');
      setImageFile(null);
      setImagePreview('');
      await loadPosts();
    } catch (err) {
      setError(err.message || 'Failed to post doubt');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleUpvote = async (postId) => {
    try {
      const data = await apiRequest(`/discussions/${postId}/upvote`, { method: 'POST' });
      setPosts((prev) =>
        prev.map((p) => (p._id === postId ? { ...p, upvotes: data.upvotes } : p))
      );
      if (activeThread?.post?._id === postId) {
        setActiveThread((prev) => ({
          ...prev,
          post: { ...prev.post, upvotes: data.upvotes },
        }));
      }
    } catch (err) {
      setError(err.message || 'Failed to update upvote');
    }
  };

  const handleDeletePost = async (postId) => {
    if (!window.confirm('Delete this doubt post and all its replies?')) return;
    try {
      await apiRequest(`/discussions/${postId}`, { method: 'DELETE' });
      setPosts((prev) => prev.filter((p) => p._id !== postId));
      if (activeThread?.post?._id === postId) {
        setActiveThread(null);
      }
    } catch (err) {
      setError(err.message || 'Failed to delete post');
    }
  };

  const openThread = async (postId) => {
    setLoadingThread(true);
    setActiveThread({ post: null, comments: [] });
    setReplyText('');
    setReplyImage(null);
    setReplyPreview('');
    setAiReply('');
    try {
      const data = await apiRequest(`/discussions/${postId}`);
      setActiveThread(data);
    } catch (err) {
      setError(err.message || 'Failed to load doubt thread');
      setActiveThread(null);
    } finally {
      setLoadingThread(false);
    }
  };

  const handleAddReply = async (e) => {
    e.preventDefault();
    if (!activeThread?.post?._id) return;
    if (!replyText.trim() && !replyImage) return;

    setSendingReply(true);
    try {
      const formData = new FormData();
      formData.append('text', replyText);
      if (replyImage) formData.append('image', replyImage);

      const token = getStoredToken();
      const response = await fetch(
        `${API_BASE_URL}/discussions/${activeThread.post._id}/comments`,
        {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Failed to post reply');

      setActiveThread((prev) => ({
        ...prev,
        post: { ...prev.post, commentsCount: data.commentsCount },
        comments: [...prev.comments, data.comment],
      }));
      setPosts((prev) =>
        prev.map((p) =>
          p._id === activeThread.post._id ? { ...p, commentsCount: data.commentsCount } : p
        )
      );
      setReplyText('');
      setReplyImage(null);
      setReplyPreview('');
    } catch (err) {
      setError(err.message || 'Failed to send reply');
    } finally {
      setSendingReply(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!activeThread?.post?._id) return;
    try {
      await apiRequest(`/discussions/${activeThread.post._id}/comments/${commentId}`, {
        method: 'DELETE',
      });
      setActiveThread((prev) => ({
        ...prev,
        comments: prev.comments.filter((c) => c._id !== commentId),
      }));
      await loadPosts();
    } catch (err) {
      setError(err.message || 'Failed to delete reply');
    }
  };

  const handleAskAiOnPost = async () => {
    if (!activeThread?.post || askingAi) return;
    setAskingAi(true);
    setAiReply('');
    try {
      const p = activeThread.post;
      const prompt = `Subject: ${p.subject}${p.chapter ? `, Chapter: ${p.chapter}` : ''}\nDoubt Title: ${p.title}\nQuestion / Description: ${p.description}\nPlease provide a clear, step-by-step explanation and solution.`;
      const data = await apiRequest('/student/ai/doubt', {
        method: 'POST',
        body: JSON.stringify({ message: prompt }),
      });
      setAiReply(data.reply || '');
    } catch (err) {
      setAiReply(err.message || 'AI Tutor is unavailable right now.');
    } finally {
      setAskingAi(false);
    }
  };

  const handleMarkSolved = async (commentId) => {
    if (!activeThread?.post?._id) return;
    try {
      const data = await apiRequest(
        `/discussions/${activeThread.post._id}/comments/${commentId}/mark-solved`,
        { method: 'PATCH' }
      );
      setActiveThread((prev) => ({
        ...prev,
        post: { ...prev.post, status: 'solved' },
        comments: prev.comments.map((c) => ({
          ...c,
          isVerifiedSolution: c._id === data.comment._id,
        })),
      }));
      setPosts((prev) =>
        prev.map((p) =>
          p._id === activeThread.post._id ? { ...p, status: 'solved' } : p
        )
      );
    } catch (err) {
      setError(err.message || 'Failed to mark verified solution');
    }
  };

  return (
    <DashboardLayout
      title="Student Discussion"
      subtitle="Post your doubts, discuss with peers, and share photo solutions — Spectrum Career Institute, Giridih"
      navItems={STUDENT_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Filters & Post Button */}
      <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadPosts()}
              placeholder="Search doubts, chapters..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-cyan-500 focus:bg-white"
            />
          </div>

          <select
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium"
          >
            <option value="">All Exams</option>
            <option value="JEE_MAIN">JEE Main</option>
            <option value="JEE_ADVANCED">JEE Advanced</option>
            <option value="NEET">NEET</option>
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium"
          >
            <option value="">All Subjects</option>
            <option value="Physics">Physics</option>
            <option value="Chemistry">Chemistry</option>
            <option value="Mathematics">Mathematics</option>
            <option value="Biology">Biology</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium"
          >
            <option value="">All Status</option>
            <option value="open">Open</option>
            <option value="solved">Solved</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium"
          >
            <option value="newest">Newest</option>
            <option value="upvoted">Most Upvoted</option>
          </select>

          <button
            type="button"
            onClick={loadPosts}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Search
          </button>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-blue-700 hover:to-cyan-700"
        >
          <Plus className="h-4 w-4" />
          Post a Doubt
        </button>
      </div>

      {/* Doubt Feed */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading student discussions...
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-cyan-300 bg-white p-12 text-center">
          <MessageSquare className="mx-auto mb-3 h-10 w-10 text-cyan-600" />
          <h3 className="text-base font-bold text-slate-900">No Doubts Posted Yet</h3>
          <p className="mt-1 text-sm text-slate-500">
            Be the first to ask a question or share a problem photo with Spectrum Career Institute peers.
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            Post a Doubt
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const upvoted = post.upvotes?.some((id) => String(id) === String(user?._id));
            const canDelete =
              String(post.authorId?._id) === String(user?._id) || user?.role === 'admin';

            return (
              <div
                key={post._id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-cyan-300"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        post.status === 'solved'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {post.status === 'solved' ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <Clock className="h-3 w-3" />
                      )}
                      {post.status === 'solved' ? 'Solved' : 'Open'}
                    </span>
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                      {post.exam.replace('_', ' ')}
                    </span>
                    <span className="rounded-full bg-cyan-50 px-2.5 py-0.5 text-xs font-semibold text-cyan-800">
                      {post.subject}
                    </span>
                    {post.chapter && (
                      <span className="text-xs text-slate-500">• {post.chapter}</span>
                    )}
                  </div>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDeletePost(post._id)}
                      className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                      title="Delete post"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openThread(post._id)}
                  className="text-left w-full group"
                >
                  <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-700">
                    {post.title}
                  </h3>
                  <div className="mt-1.5 line-clamp-2 text-sm text-slate-600">
                    <MathText text={post.description} />
                  </div>
                </button>

                {post.imageUrl && (
                  <button
                    type="button"
                    onClick={() => openThread(post._id)}
                    className="mt-3 block overflow-hidden rounded-xl border border-slate-200"
                  >
                    <img
                      src={post.imageUrl}
                      alt="Doubt attachment"
                      className="max-h-48 w-auto object-contain bg-slate-50"
                    />
                  </button>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleUpvote(post._id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold transition ${
                        upvoted
                          ? 'border-blue-300 bg-blue-50 text-blue-700'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                      {post.upvotes?.length || 0}
                    </button>

                    <button
                      type="button"
                      onClick={() => openThread(post._id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      {post.commentsCount || 0} Replies
                    </button>
                  </div>

                  <div>
                    Posted by{' '}
                    <span className="font-semibold text-slate-800">
                      {post.authorId?.name || 'Student'}
                    </span>{' '}
                    • {new Date(post.createdAt).toLocaleDateString()}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* + Post a Doubt Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">Post a Doubt</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePost} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Doubt in Rotational Motion rolling on incline"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Exam</label>
                  <select
                    value={exam}
                    onChange={(e) => setExam(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="JEE_MAIN">JEE Main</option>
                    <option value="JEE_ADVANCED">JEE Advanced</option>
                    <option value="NEET">NEET</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Subject</label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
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
                    Chapter (optional)
                  </label>
                  <input
                    type="text"
                    value={chapter}
                    onChange={(e) => setChapter(e.target.value)}
                    placeholder="e.g., Electrostatics"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Description (KaTeX $...$ supported)
                </label>
                <textarea
                  rows={4}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your question or where you got stuck..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Attach Question Photo (optional, max 5 MB)
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-cyan-300 bg-cyan-50/40 px-4 py-3 text-xs font-medium text-cyan-800 hover:bg-cyan-50">
                  <ImagePlus className="h-4 w-4" />
                  <span>{imageFile ? imageFile.name : 'Upload JPG, PNG, or WEBP'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setImageFile(f);
                      setImagePreview(f ? URL.createObjectURL(f) : '');
                    }}
                    className="hidden"
                  />
                </label>
                {imagePreview && (
                  <img
                    src={imagePreview}
                    alt="Preview"
                    className="mt-2 max-h-40 rounded-xl border border-slate-200 object-contain"
                  />
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                  {creating ? 'Posting...' : 'Post Doubt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Doubt Thread Detail Modal */}
      {activeThread && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-bold text-slate-900">
                {activeThread.post ? activeThread.post.title : 'Loading thread...'}
              </h2>
              <button
                type="button"
                onClick={() => setActiveThread(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {loadingThread ? (
                <p className="py-8 text-center text-sm text-slate-500">Loading discussion...</p>
              ) : activeThread.post ? (
                <>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-800">
                        {activeThread.post.authorId?.name || 'Student'}
                      </span>
                      <span className="text-slate-400">•</span>
                      <span className="text-blue-700 font-medium">
                        {activeThread.post.subject}
                      </span>
                      <span
                        className={`ml-auto rounded-full px-2.5 py-0.5 font-semibold ${
                          activeThread.post.status === 'solved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {activeThread.post.status === 'solved' ? 'Solved' : 'Open'}
                      </span>
                    </div>

                    <div className="text-sm text-slate-900">
                      <MathText text={activeThread.post.description} />
                    </div>

                    {activeThread.post.imageUrl && (
                      <img
                        src={activeThread.post.imageUrl}
                        alt="Question"
                        className="max-h-72 rounded-xl border border-slate-200 bg-white object-contain"
                      />
                    )}

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={handleAskAiOnPost}
                        disabled={askingAi}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 disabled:opacity-60"
                      >
                        {askingAi ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Bot className="h-3.5 w-3.5" />
                        )}
                        {askingAi ? 'Asking AI Tutor...' : 'Ask AI Tutor'}
                      </button>
                    </div>
                  </div>

                  {aiReply && (
                    <div className="rounded-2xl border border-cyan-200 bg-cyan-50/70 p-4 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-900">
                        <Bot className="h-4 w-4 text-cyan-700" />
                        Spectrum CBT AI Tutor Explanation
                      </div>
                      <div className="text-sm text-slate-800">
                        <MathText text={aiReply} />
                      </div>
                    </div>
                  )}

                  {/* Comments */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Replies &amp; Solutions ({activeThread.comments.length})
                    </h3>

                    {activeThread.comments.length === 0 ? (
                      <p className="text-sm text-slate-500">
                        No replies yet. Share your explanation or handwritten photo solution below!
                      </p>
                    ) : (
                      activeThread.comments.map((c) => {
                        const isPostOwnerOrAdmin =
                          String(activeThread.post.authorId?._id) === String(user?._id) ||
                          user?.role === 'admin';
                        const canDeleteComment =
                          String(c.authorId?._id) === String(user?._id) ||
                          user?.role === 'admin';

                        return (
                          <div
                            key={c._id}
                            className={`rounded-2xl border p-4 space-y-2 ${
                              c.isVerifiedSolution
                                ? 'border-emerald-300 bg-emerald-50/60'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900">
                                  {c.authorId?.name || 'Student'}
                                </span>
                                {c.authorId?.role === 'admin' && (
                                  <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">
                                    Faculty
                                  </span>
                                )}
                                {c.isVerifiedSolution && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                    <CheckCircle2 className="h-3 w-3" />
                                    Verified Solution
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                {isPostOwnerOrAdmin && !c.isVerifiedSolution && (
                                  <button
                                    type="button"
                                    onClick={() => handleMarkSolved(c._id)}
                                    className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                                  >
                                    Mark as Solution
                                  </button>
                                )}
                                {canDeleteComment && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteComment(c._id)}
                                    className="rounded-lg p-1 text-red-500 hover:bg-red-50"
                                    title="Delete reply"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {c.text && (
                              <div className="text-sm text-slate-800">
                                <MathText text={c.text} />
                              </div>
                            )}

                            {c.imageUrl && (
                              <img
                                src={c.imageUrl}
                                alt="Solution attachment"
                                className="max-h-64 rounded-xl border border-slate-200 bg-white object-contain"
                              />
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              ) : null}
            </div>

            {/* Reply Form */}
            {activeThread.post && (
              <form
                onSubmit={handleAddReply}
                className="border-t border-slate-200 bg-slate-50 p-4 space-y-2.5 rounded-b-2xl"
              >
                {replyPreview && (
                  <div className="flex items-center gap-2">
                    <img
                      src={replyPreview}
                      alt="Reply preview"
                      className="h-16 rounded-lg border border-slate-300 object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setReplyImage(null);
                        setReplyPreview('');
                      }}
                      className="text-xs font-semibold text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <label className="cursor-pointer rounded-xl border border-slate-300 bg-white p-2.5 text-slate-600 hover:bg-slate-100" title="Attach photo solution">
                    <ImagePlus className="h-4 w-4" />
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        setReplyImage(f);
                        setReplyPreview(f ? URL.createObjectURL(f) : '');
                      }}
                      className="hidden"
                    />
                  </label>

                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write an explanation or attach a photo solution..."
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-cyan-500"
                  />

                  <button
                    type="submit"
                    disabled={sendingReply}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" />
                    Reply
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
