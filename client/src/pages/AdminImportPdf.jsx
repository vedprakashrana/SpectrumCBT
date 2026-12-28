import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileUp, UploadCloud, Loader2, ShieldCheck } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { ADMIN_NAV_ITEMS } from '../constants/adminNav';
import { getStoredToken } from '../services/api';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export default function AdminImportPdf() {
  const navigate = useNavigate();

  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [exam, setExam] = useState('NEET');
  const [testType, setTestType] = useState('PYQ');
  const [year, setYear] = useState('2026');
  const [shift, setShift] = useState('');
  const [subject, setSubject] = useState('Physics');
  const [chapter, setChapter] = useState('PYQ / Full Syllabus');
  const [durationMinutes, setDurationMinutes] = useState(180);

  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleImport = async (e) => {
    e.preventDefault();
    if (!file) {
      setError('Please select a PDF file first.');
      return;
    }

    setError('');
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('pdf', file);
      formData.append('title', title);
      formData.append('exam', exam);
      formData.append('testType', testType);
      if (testType === 'PYQ' && year) formData.append('year', year);
      if (testType === 'PYQ' && shift) formData.append('shift', shift);
      formData.append('subject', subject);
      formData.append('chapter', chapter);
      formData.append('durationMinutes', String(durationMinutes));

      const token = getStoredToken();
      const response = await fetch(`${API_BASE_URL}/admin/tests/import-pdf`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || 'Failed to import PDF');
      }

      navigate(`/admin/tests/${data.test._id}/review`);
    } catch (err) {
      setError(err.message || 'Failed to import PDF');
    } finally {
      setUploading(false);
    }
  };

  return (
    <DashboardLayout
      title="Import Test from PDF"
      subtitle="Upload PYQ or question paper PDFs directly without using Gemini API quota"
      navItems={ADMIN_NAV_ITEMS}
    >
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
          <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
          <div>
            <p className="font-bold text-sm">Zero AI API Quota Used</p>
            <p className="mt-0.5">
              Extracts numbered questions (<code>1.</code>, <code>Q1.</code>), options (<code>(A)-(D)</code> or <code>1)-4)</code>), section headers (<code>PHYSICS</code>, <code>CHEMISTRY</code>, <code>MATHEMATICS</code>, <code>BIOLOGY</code>), answers (<code>Ans:</code>), and solutions (<code>Sol:</code>) locally on your server—even for 180-question NEET or 75-question JEE papers.
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form
          onSubmit={handleImport}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
        >
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Question Paper / PYQ PDF
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-cyan-300 bg-cyan-50/40 p-6 text-center transition hover:bg-cyan-50">
              <UploadCloud className="mb-2 h-8 w-8 text-cyan-600" />
              <span className="text-sm font-semibold text-slate-800">
                {file ? file.name : 'Click to choose a PDF file (max 20 MB)'}
              </span>
              <span className="mt-1 text-xs text-slate-500">
                Text-based PDFs work best (NTA / coaching test papers / PYQ booklets)
              </span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Test Title (optional)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Spectrum NEET UG PYQ 2024"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-cyan-500 focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Exam</label>
              <select
                value={exam}
                onChange={(e) => setExam(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm"
              >
                <option value="JEE_MAIN">JEE Main</option>
                <option value="JEE_ADVANCED">JEE Advanced</option>
                <option value="NEET">NEET (UG)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Test Type</label>
              <select
                value={testType}
                onChange={(e) => setTestType(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm"
              >
                <option value="PYQ">PYQ Paper</option>
                <option value="FULL_MOCK">Full Mock Test</option>
                <option value="PART_TEST">Part Test</option>
                <option value="CHAPTER_TEST">Chapter Test</option>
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Default Subject
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Default Chapter
              </label>
              <input
                type="text"
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Duration (mins)
              </label>
              <input
                type="number"
                min={5}
                max={240}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 py-3 text-sm font-semibold text-white shadow-md hover:from-blue-700 hover:to-cyan-700 disabled:opacity-60"
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Extracting Questions from PDF...
              </>
            ) : (
              <>
                <FileUp className="h-4 w-4" />
                Extract Questions &amp; Create Draft Test
              </>
            )}
          </button>
        </form>
      </div>
    </DashboardLayout>
  );
}
