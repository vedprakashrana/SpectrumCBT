import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileSpreadsheet,
  UploadCloud,
  Download,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Loader2,
  ImagePlus,
  ExternalLink,
  Calendar,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { ADMIN_NAV_ITEMS } from '../constants/adminNav';
import { apiRequest } from '../services/api';

const SAMPLE_MULTI_TEMPLATE = {
  papers: [
    {
      title: 'Spectrum JEE Main Full Mock #1',
      exam: 'JEE_MAIN',
      testType: 'FULL_MOCK',
      durationMinutes: 180,
      totalMarks: 300,
      questions: [
        {
          subject: 'Physics',
          chapter: 'Electrostatics',
          questionType: 'MCQ_SINGLE',
          questionText:
            'A point charge $q$ is placed at the centre of a cube of side $a$. The electric flux through one face is:',
          options: [
            '$\\frac{q}{\\varepsilon_0}$',
            '$\\frac{q}{6\\varepsilon_0}$',
            '$\\frac{q}{4\\varepsilon_0}$',
            '$\\frac{6q}{\\varepsilon_0}$',
          ],
          correctAnswer: 'B',
          solution: 'By Gauss law, flux through 1 of 6 symmetric faces is $q/(6\\varepsilon_0)$.',
          difficulty: 'medium',
          marks: 4,
          negativeMarks: 1,
        },
      ],
    },
    {
      title: 'NEET 2025 Official Paper',
      exam: 'NEET',
      testType: 'PYQ',
      year: 2025,
      shift: 'May 4',
      durationMinutes: 180,
      totalMarks: 720,
      questions: [
        {
          subject: 'Biology',
          chapter: 'Cell Cycle and Division',
          questionType: 'MCQ_SINGLE',
          questionText:
            'Crossing over between non-sister chromatids of homologous chromosomes occurs during:',
          options: ['Leptotene', 'Zygotene', 'Pachytene', 'Diplotene'],
          correctAnswer: 'C',
          solution: 'Crossing over occurs during the pachytene stage of Prophase I.',
          difficulty: 'easy',
          marks: 4,
          negativeMarks: 1,
        },
      ],
    },
  ],
};

function detectMetaFromFilename(filename = '') {
  const base = String(filename).replace(/\.(json|csv)$/i, '').replace(/[_-]+/g, ' ').trim();
  let exam = 'JEE_MAIN';
  if (/neet/i.test(base)) exam = 'NEET';
  else if (/adv(anced)?/i.test(base)) exam = 'JEE_ADVANCED';

  let testType = 'FULL_MOCK';
  if (/pyq|previous/i.test(base)) testType = 'PYQ';
  else if (/chapter/i.test(base)) testType = 'CHAPTER_TEST';
  else if (/part/i.test(base)) testType = 'PART_TEST';

  const yearMatch = base.match(/\b(20\d{2})\b/);
  const year = yearMatch ? Number(yearMatch[1]) : 2026;

  const shiftMatch = base.match(/(shift\s*\d+|jan\s*\d+|feb\s*\d+|apr\s*\d+|paper\s*\d+)/i);
  const shift = shiftMatch ? shiftMatch[0] : '';

  return {
    title: base || 'Imported Test Paper',
    exam,
    testType,
    year,
    shift,
  };
}

function parseCsvLine(line) {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseCsvToQuestions(csvText) {
  const lines = csvText.replace(/\r\n/g, '\n').split('\n').filter((l) => l.trim());
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (name) => headers.indexOf(name.toLowerCase());
  const rows = [];

  for (let r = 1; r < lines.length; r += 1) {
    const cols = parseCsvLine(lines[r]);
    const get = (name) => {
      const i = idx(name);
      return i >= 0 ? cols[i] ?? '' : '';
    };
    const questionType = (get('questionType') || 'MCQ_SINGLE').toUpperCase();
    const options =
      questionType === 'NUMERICAL'
        ? []
        : [get('optionA'), get('optionB'), get('optionC'), get('optionD')].filter((v) => v !== '');
    rows.push({
      subject: get('subject') || 'Physics',
      chapter: get('chapter') || 'General',
      questionType,
      questionText: get('questionText'),
      options,
      correctAnswer: get('correctAnswer'),
      solution: get('solution'),
      difficulty: (get('difficulty') || 'medium').toLowerCase(),
      marks: get('marks') ? Number(get('marks')) : 4,
      negativeMarks: get('negativeMarks') ? Number(get('negativeMarks')) : 1,
    });
  }
  return rows;
}

function extractQuestionsFromParsedObject(obj) {
  if (Array.isArray(obj)) return obj;
  if (Array.isArray(obj?.questions)) return obj.questions;
  if (Array.isArray(obj?.sections)) {
    return obj.sections.flatMap((sec) =>
      (Array.isArray(sec?.questions) ? sec.questions : []).map((q) => ({
        subject: sec.subject || q.subject,
        ...q,
      }))
    );
  }
  return [];
}

function makeQueueEntry({
  filename,
  title,
  exam,
  testType,
  year,
  shift,
  chapter,
  durationMinutes,
  totalMarks,
  questions,
  sections,
  parseError = '',
}) {
  const resolvedQuestions = Array.isArray(questions)
    ? questions
    : extractQuestionsFromParsedObject({ sections });
  const validCount = resolvedQuestions.length;
  const resolvedType = ['FULL_MOCK', 'PART_TEST', 'CHAPTER_TEST', 'PYQ'].includes(testType)
    ? testType
    : 'FULL_MOCK';
  const resolvedExam = ['JEE_MAIN', 'JEE_ADVANCED', 'NEET'].includes(exam) ? exam : 'JEE_MAIN';
  const status = parseError || validCount === 0 ? 'Error' : 'Ready';

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    filename,
    title: title || filename,
    exam: resolvedExam,
    testType: resolvedType,
    year: year || 2026,
    shift: shift || '',
    chapter: chapter || '',
    durationMinutes: durationMinutes || 180,
    totalMarks: totalMarks || (resolvedExam === 'NEET' ? 720 : resolvedExam === 'JEE_MAIN' ? 300 : 180),
    questions: resolvedQuestions,
    status,
    errorReason: parseError || (validCount === 0 ? 'No questions detected' : ''),
  };
}

export default function AdminPyqImporter() {
  const [queue, setQueue] = useState([]);
  const [masterJson, setMasterJson] = useState('');
  const [defaultTestType, setDefaultTestType] = useState('FULL_MOCK');
  const [publishImmediately, setPublishImmediately] = useState(false);

  // Schedule window
  const [scheduleMode, setScheduleMode] = useState('always');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');

  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(null);
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');

  const handleFilesAdded = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    setError('');
    setReport(null);

    const newEntries = [];
    for (const file of Array.from(fileList)) {
      const meta = detectMetaFromFilename(file.name);
      try {
        const text = await file.text();
        if (file.name.toLowerCase().endsWith('.csv')) {
          const qs = parseCsvToQuestions(text);
          newEntries.push(makeQueueEntry({ filename: file.name, ...meta, questions: qs }));
        } else {
          const parsed = JSON.parse(text);
          if (Array.isArray(parsed)) {
            newEntries.push(makeQueueEntry({ filename: file.name, ...meta, questions: parsed }));
          } else if (Array.isArray(parsed?.papers)) {
            parsed.papers.forEach((p, idx) => {
              newEntries.push(
                makeQueueEntry({
                  filename: `${file.name} (#${idx + 1})`,
                  ...meta,
                  ...p,
                })
              );
            });
          } else {
            newEntries.push(makeQueueEntry({ filename: file.name, ...meta, ...parsed }));
          }
        }
      } catch (err) {
        newEntries.push(
          makeQueueEntry({
            filename: file.name,
            ...meta,
            questions: [],
            parseError: err.message || 'Invalid JSON/CSV',
          })
        );
      }
    }

    setQueue((prev) => [...prev, ...newEntries]);
  };

  const handleAddMasterJson = () => {
    setError('');
    if (!masterJson.trim()) return;
    try {
      const parsed = JSON.parse(masterJson);
      const list = Array.isArray(parsed?.papers)
        ? parsed.papers
        : Array.isArray(parsed) && parsed[0]?.questions
          ? parsed
          : [
              {
                title: parsed?.title || 'Imported JSON Test',
                exam: parsed?.exam || 'JEE_MAIN',
                testType: parsed?.testType || defaultTestType,
                year: parsed?.year,
                shift: parsed?.shift,
                chapter: parsed?.chapter,
                questions: Array.isArray(parsed) ? parsed : parsed?.questions || [],
              },
            ];

      const entries = list.map((p, idx) =>
        makeQueueEntry({
          filename: `Pasted JSON #${idx + 1}`,
          testType: p.testType || defaultTestType,
          ...p,
        })
      );
      setQueue((prev) => [...prev, ...entries]);
      setMasterJson('');
    } catch (err) {
      setError(`Invalid JSON: ${err.message}`);
    }
  };

  const updateQueueItem = (id, field, value) => {
    setQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const removeQueueItem = (id) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const downloadSampleTemplate = () => {
    const blob = new Blob([JSON.stringify(SAMPLE_MULTI_TEMPLATE, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'spectrum-cbt-test-json-template.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const readyPapers = useMemo(
    () => queue.filter((item) => item.status === 'Ready'),
    [queue]
  );

  const handleBatchImport = async () => {
    if (readyPapers.length === 0) return;
    setError('');
    setReport(null);
    setImporting(true);

    const created = [];
    const failed = [];
    let totalQuestionsInserted = 0;

    for (let i = 0; i < readyPapers.length; i += 1) {
      const item = readyPapers[i];
      setProgress({
        current: i + 1,
        total: readyPapers.length,
        message: `Importing test ${i + 1} of ${readyPapers.length}: ${item.title}...`,
      });

      try {
        const res = await apiRequest('/admin/tests/import-json', {
          method: 'POST',
          body: JSON.stringify({
            status: publishImmediately ? 'published' : 'draft',
            papers: [
              {
                title: item.title,
                exam: item.exam,
                testType: item.testType,
                ...(item.testType === 'PYQ' && item.year ? { year: Number(item.year) } : {}),
                ...(item.testType === 'PYQ' && item.shift ? { shift: item.shift } : {}),
                ...((item.testType === 'CHAPTER_TEST' || item.testType === 'PART_TEST') && item.chapter
                  ? { chapter: item.chapter }
                  : {}),
                ...(scheduleMode === 'scheduled' && startTime
                  ? { startTime: new Date(startTime).toISOString() }
                  : {}),
                ...(scheduleMode === 'scheduled' && endTime
                  ? { endTime: new Date(endTime).toISOString() }
                  : {}),
                durationMinutes: Number(item.durationMinutes) || 180,
                totalMarks: Number(item.totalMarks) || undefined,
                questions: item.questions,
              },
            ],
          }),
        });

        if (Array.isArray(res.created)) created.push(...res.created);
        if (Array.isArray(res.failed)) failed.push(...res.failed);
        totalQuestionsInserted += res.summary?.totalQuestionsInserted || 0;
      } catch (err) {
        failed.push({ name: item.title, reason: err.message || 'Import failed' });
      }
    }

    setReport({
      papersCreated: created.length,
      totalQuestionsInserted,
      failedCount: failed.length,
      created,
      failed,
    });
    setQueue((prev) => prev.filter((item) => item.status !== 'Ready'));
    setImporting(false);
    setProgress(null);
  };

  return (
    <DashboardLayout
      title="JSON Test Importer"
      subtitle="Import Full Mock, Part Test, Chapter Test, or PYQ Papers for JEE & NEET via JSON or CSV"
      navItems={ADMIN_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="space-y-6">
        {/* Multi-File Dropzone + Template */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="h-5 w-5 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">
                1. Upload JSON / CSV Test Files
              </h2>
            </div>

            <button
              type="button"
              onClick={downloadSampleTemplate}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-50 px-3.5 py-1.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100"
            >
              <Download className="h-3.5 w-3.5" />
              Download Sample JSON Template
            </button>
          </div>

          <p className="text-xs text-slate-500">
            Supported <code>testType</code> values in JSON: <code>FULL_MOCK</code>, <code>PART_TEST</code>, <code>CHAPTER_TEST</code>, <code>PYQ</code> (defaults to <code>FULL_MOCK</code> if omitted).
          </p>

          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFilesAdded(e.dataTransfer.files);
            }}
            className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-cyan-300 bg-cyan-50/40 p-8 text-center transition hover:bg-cyan-50"
          >
            <UploadCloud className="mb-2 h-9 w-9 text-cyan-600" />
            <span className="text-sm font-semibold text-slate-800">
              Drag &amp; drop one or multiple .JSON / .CSV test files here, or click to select
            </span>
            <span className="mt-1 text-xs text-slate-500">
              Supports Full Mocks, Part Tests, Chapter Tests, and PYQ Papers
            </span>
            <input
              type="file"
              multiple
              accept=".json,.csv,application/json,text/csv"
              onChange={(e) => {
                handleFilesAdded(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>

          {/* Paste JSON Editor */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-600">
                Or Paste Test JSON directly
              </label>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">Default Test Type:</span>
                <select
                  value={defaultTestType}
                  onChange={(e) => setDefaultTestType(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold"
                >
                  <option value="FULL_MOCK">Full Mock Test</option>
                  <option value="PART_TEST">Part Test</option>
                  <option value="CHAPTER_TEST">Chapter Test</option>
                  <option value="PYQ">PYQ Paper</option>
                </select>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <textarea
                rows={3}
                value={masterJson}
                onChange={(e) => setMasterJson(e.target.value)}
                placeholder='Paste { "title": "...", "testType": "FULL_MOCK", "questions": [...] } or { "papers": [...] }...'
                className="flex-1 rounded-xl border border-slate-300 bg-slate-50 p-2.5 font-mono text-xs outline-none focus:border-cyan-500 focus:bg-white"
              />
              <button
                type="button"
                onClick={handleAddMasterJson}
                className="shrink-0 rounded-xl bg-[#0f3460] px-4 py-2 text-xs font-semibold text-white hover:bg-[#16457d]"
              >
                Add to Queue
              </button>
            </div>
          </div>
        </div>

        {/* Upload Queue Table */}
        {queue.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-slate-200 px-6 py-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    2. Import Queue ({queue.length} Test{queue.length > 1 ? 's' : ''})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Configure Title, Exam, Test Type, and conditional PYQ/Chapter fields inline.
                  </p>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={publishImmediately}
                    onChange={(e) => setPublishImmediately(e.target.checked)}
                    className="h-4 w-4 rounded accent-emerald-600"
                  />
                  Publish all tests live immediately
                </label>
              </div>

              {/* Schedule Options */}
              <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-xs">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                  <Calendar className="h-3.5 w-3.5 text-cyan-600" />
                  Schedule:
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                  <input
                    type="radio"
                    name="schedMode"
                    checked={scheduleMode === 'always'}
                    onChange={() => setScheduleMode('always')}
                    className="accent-blue-600"
                  />
                  Always Open / Live Now
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                  <input
                    type="radio"
                    name="schedMode"
                    checked={scheduleMode === 'scheduled'}
                    onChange={() => setScheduleMode('scheduled')}
                    className="accent-blue-600"
                  />
                  Set Start / End Window
                </label>
                {scheduleMode === 'scheduled' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="datetime-local"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                    />
                    <span className="text-slate-400">to</span>
                    <input
                      type="datetime-local"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Test Title</th>
                    <th className="px-4 py-3">Exam</th>
                    <th className="px-4 py-3">Test Type</th>
                    <th className="px-4 py-3">Details</th>
                    <th className="px-4 py-3">Qs</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {queue.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 text-xs font-medium text-slate-600 max-w-[130px] truncate">
                        {item.filename}
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => updateQueueItem(item.id, 'title', e.target.value)}
                          className="w-full min-w-[180px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={item.exam}
                          onChange={(e) => updateQueueItem(item.id, 'exam', e.target.value)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium"
                        >
                          <option value="JEE_MAIN">JEE Main</option>
                          <option value="JEE_ADVANCED">JEE Advanced</option>
                          <option value="NEET">NEET</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={item.testType}
                          onChange={(e) => updateQueueItem(item.id, 'testType', e.target.value)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium"
                        >
                          <option value="FULL_MOCK">Full Mock Test</option>
                          <option value="PART_TEST">Part Test</option>
                          <option value="CHAPTER_TEST">Chapter Test</option>
                          <option value="PYQ">PYQ Paper</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        {item.testType === 'PYQ' ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={2000}
                              max={2035}
                              value={item.year}
                              onChange={(e) => updateQueueItem(item.id, 'year', e.target.value)}
                              className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                              title="PYQ Year"
                            />
                            <input
                              type="text"
                              value={item.shift}
                              onChange={(e) => updateQueueItem(item.id, 'shift', e.target.value)}
                              placeholder="Shift"
                              className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            />
                          </div>
                        ) : item.testType === 'CHAPTER_TEST' || item.testType === 'PART_TEST' ? (
                          <input
                            type="text"
                            value={item.chapter}
                            onChange={(e) => updateQueueItem(item.id, 'chapter', e.target.value)}
                            placeholder="Chapter / Topic"
                            className="w-36 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                          />
                        ) : (
                          <span className="text-xs text-slate-400">Full Syllabus</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-bold text-slate-800">
                        {item.questions.length}
                      </td>
                      <td className="px-4 py-3">
                        {item.status === 'Ready' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" /> Ready
                          </span>
                        ) : (
                          <span
                            title={item.errorReason}
                            className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700"
                          >
                            <AlertTriangle className="h-3 w-3" /> Error
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => removeQueueItem(item.id)}
                          className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {importing && progress && (
              <div className="border-t border-slate-100 bg-blue-50/70 px-6 py-4 space-y-2">
                <div className="flex justify-between text-xs font-semibold text-blue-900">
                  <span>{progress.message}</span>
                  <span>{Math.round((progress.current / progress.total) * 100)}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-blue-200">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 transition-all duration-300"
                    style={{ width: `${Math.round((progress.current / progress.total) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-6 py-4">
              <button
                type="button"
                disabled={importing || readyPapers.length === 0}
                onClick={handleBatchImport}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-blue-700 hover:to-cyan-700 disabled:opacity-50"
              >
                {importing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                {importing
                  ? 'Importing Tests...'
                  : `${publishImmediately ? 'Publish All Live' : 'Save All as Draft'} (${readyPapers.length})`}
              </button>
            </div>
          </div>
        )}

        {/* Batch Summary Report */}
        {report && (
          <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-emerald-800">
                  Import Complete: {report.papersCreated} Test(s) Created ({report.totalQuestionsInserted} Questions)
                </h3>
                {report.failedCount > 0 && (
                  <p className="text-xs font-semibold text-red-600">
                    {report.failedCount} test(s) failed validation.
                  </p>
                )}
              </div>
              <Link
                to="/admin/tests"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f3460] px-4 py-2 text-xs font-semibold text-white"
              >
                Go to Test Manager
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>

            {report.created.length > 0 && (
              <div className="space-y-2">
                {report.created.map((c) => (
                  <div
                    key={c.testId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900">{c.title}</span>
                      <span className="ml-2 text-slate-500">
                        • {c.testType} • {c.insertedCount} Qs inserted
                        {c.skippedCount > 0 ? ` (${c.skippedCount} skipped)` : ''} • Status:{' '}
                        <strong className="uppercase">{c.status}</strong>
                      </span>
                      {c.skippedReasons?.length > 0 && (
                        <p className="mt-1 text-[11px] text-amber-700">
                          Skipped: {c.skippedReasons.map((r) => `Q${r.index}: ${r.reason}`).join(' | ')}
                        </p>
                      )}
                    </div>
                    <Link
                      to={`/admin/create-test/${c.testId}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Attach Diagrams / Publish
                    </Link>
                  </div>
                ))}
              </div>
            )}

            {report.failed.length > 0 && (
              <div className="space-y-2 text-xs text-red-700">
                {report.failed.map((f, idx) => (
                  <div key={idx} className="rounded-lg border border-red-200 bg-red-50 px-3 py-2">
                    <p>
                      <strong>{f.name}:</strong> {f.reason}
                    </p>
                    {Array.isArray(f.skippedReasons) && f.skippedReasons.length > 0 && (
                      <p className="mt-1 text-[11px] text-red-600">
                        Details: {f.skippedReasons.map((r) => `Q${r.index}: ${r.reason}`).join(' | ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
