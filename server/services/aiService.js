const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

const FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-2.5-pro',
];

function getGeminiConfig() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    const err = new Error('GEMINI_API_KEY is not configured in server/.env');
    err.status = 500;
    throw err;
  }
  const primary = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const models = Array.from(new Set([primary, ...FALLBACK_MODELS]));
  return { apiKey, models };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestGeminiWithFallback(body) {
  const { apiKey, models } = getGeminiConfig();
  let lastErrorMsg = 'Gemini API request failed';

  for (const model of models) {
    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const payload = await response.json().catch(() => ({}));
      if (response.ok) {
        const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) {
          lastErrorMsg = 'Gemini API returned an empty response';
          break;
        }
        return text;
      }

      lastErrorMsg = payload?.error?.message || `Gemini API request failed (${response.status})`;
      const isTransient = response.status === 429 || response.status === 503;
      const isModelUnavailable = response.status === 404 || response.status === 400;

      if (isTransient && attempt === 0) {
        await sleep(800);
        continue;
      }
      if (isTransient || isModelUnavailable) {
        break;
      }

      const err = new Error(lastErrorMsg);
      err.status = 502;
      throw err;
    }
  }

  const err = new Error(lastErrorMsg);
  err.status = 502;
  throw err;
}

function tryParseJson(rawText) {
  if (!rawText) return null;
  let cleaned = String(rawText).trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callGeminiJson({ systemInstruction, prompt, responseSchema }) {
  const body = {
    systemInstruction: {
      parts: [{ text: systemInstruction }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: prompt }],
      },
    ],
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 32768,
      responseMimeType: 'application/json',
      responseSchema,
    },
  };

  for (let parseAttempt = 0; parseAttempt < 2; parseAttempt += 1) {
    const text = await requestGeminiWithFallback(body);
    const parsed = tryParseJson(text);
    if (parsed !== null) {
      return parsed;
    }
  }

  const err = new Error('Gemini API returned invalid JSON after retry');
  err.status = 502;
  throw err;
}

function normalizeQuestionPayload(raw, fallbackExam, fallbackSubject, fallbackChapter) {
  const questionType = ['MCQ_SINGLE', 'MCQ_MULTI', 'NUMERICAL'].includes(raw.questionType)
    ? raw.questionType
    : 'MCQ_SINGLE';

  let options = Array.isArray(raw.options) ? raw.options.map((o) => String(o)) : [];
  if (questionType === 'NUMERICAL') {
    options = [];
  } else if (options.length > 4) {
    options = options.slice(0, 4);
  }

  let correctAnswer = raw.correctAnswer;
  if (questionType === 'MCQ_MULTI') {
    if (Array.isArray(raw.correctAnswerList) && raw.correctAnswerList.length > 0) {
      correctAnswer = raw.correctAnswerList.map((a) => String(a).trim().toUpperCase());
    } else if (typeof raw.correctAnswer === 'string') {
      correctAnswer = raw.correctAnswer
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
    } else {
      correctAnswer = ['A'];
    }
  } else if (questionType === 'NUMERICAL') {
    const parsed = Number(raw.correctAnswer);
    correctAnswer = Number.isFinite(parsed) ? parsed : 0;
  } else {
    const letter = String(raw.correctAnswer || 'A').trim().toUpperCase().charAt(0);
    correctAnswer = ['A', 'B', 'C', 'D'].includes(letter) ? letter : 'A';
  }

  return {
    exam: fallbackExam,
    subject: String(raw.subject || fallbackSubject || 'Physics').trim(),
    chapter: String(raw.chapter || fallbackChapter || 'General').trim(),
    conceptTag: String(raw.conceptTag || '').trim(),
    difficulty: ['easy', 'medium', 'hard'].includes(raw.difficulty) ? raw.difficulty : 'medium',
    questionType,
    questionText: String(raw.questionText || '').trim(),
    options,
    correctAnswer,
    solution: String(raw.solution || '').trim(),
    marks: Number.isFinite(Number(raw.marks)) ? Number(raw.marks) : 4,
    negativeMarks:
      Number.isFinite(Number(raw.negativeMarks))
        ? Number(raw.negativeMarks)
        : questionType === 'NUMERICAL'
          ? 0
          : 1,
    isAiGenerated: true,
  };
}

const QUESTION_ITEM_SCHEMA = {
  type: 'OBJECT',
  properties: {
    subject: { type: 'STRING' },
    chapter: { type: 'STRING' },
    conceptTag: { type: 'STRING' },
    difficulty: { type: 'STRING', enum: ['easy', 'medium', 'hard'] },
    questionType: { type: 'STRING', enum: ['MCQ_SINGLE', 'MCQ_MULTI', 'NUMERICAL'] },
    questionText: { type: 'STRING' },
    options: { type: 'ARRAY', items: { type: 'STRING' } },
    correctAnswer: { type: 'STRING' },
    correctAnswerList: { type: 'ARRAY', items: { type: 'STRING' } },
    solution: { type: 'STRING' },
    marks: { type: 'INTEGER' },
    negativeMarks: { type: 'INTEGER' },
  },
  required: [
    'subject',
    'chapter',
    'conceptTag',
    'difficulty',
    'questionType',
    'questionText',
    'options',
    'correctAnswer',
    'solution',
    'marks',
    'negativeMarks',
  ],
};

/**
 * Generate NTA-pattern questions using Gemini API with strict JSON schema output.
 */
async function generateQuestions({
  exam = 'JEE_MAIN',
  subject = 'Physics',
  chapter = 'Mixed Chapters',
  difficultyRatio = { easy: 30, medium: 50, hard: 20 },
  count = 5,
  topicNotes = '',
  typeConstraint = '',
  negativeMarksOverride = null,
}) {
  const safeCount = Math.min(Math.max(Number(count) || 5, 1), 180);
  const easyPct = Number(difficultyRatio?.easy ?? 30);
  const mediumPct = Number(difficultyRatio?.medium ?? 50);
  const hardPct = Number(difficultyRatio?.hard ?? 20);

  const allowedTypes =
    typeConstraint ||
    (exam === 'JEE_ADVANCED'
      ? 'MCQ_SINGLE, MCQ_MULTI, NUMERICAL (non-negative integer), and Match-the-List (formatted as MCQ_SINGLE with 4 matching combinations)'
      : exam === 'NEET'
        ? 'MCQ_SINGLE only (with 4 options)'
        : 'MCQ_SINGLE and NUMERICAL (about 80% MCQ_SINGLE and 20% NUMERICAL)');

  const systemInstruction = `You are an expert NTA exam paper setter for Indian competitive exams (JEE Main, JEE Advanced, NEET UG).
Always produce scientifically accurate, original, exam-grade questions with clear step-by-step solutions across diverse chapters of the requested subject.
Wrap all mathematical and chemical formulas in KaTeX delimiters: inline $...$ or display $$...$$.
For MCQ_SINGLE, provide exactly 4 options (without A/B/C/D prefixes) and set correctAnswer to "A", "B", "C", or "D".
For MCQ_MULTI, provide exactly 4 options and set correctAnswerList to an array of correct letters like ["A", "C"] and correctAnswer to "A,C".
For NUMERICAL, set options to an empty array [] and correctAnswer to a numeric string like "4.5" or "12".`;

  const prompt = `Generate ${safeCount} ${exam} questions.
Subject(s): ${subject}
Chapter(s): ${chapter}
Allowed question types: ${allowedTypes}
Target difficulty split: ${easyPct}% easy, ${mediumPct}% medium, ${hardPct}% hard.
${topicNotes ? `Additional instructions / topic focus: ${topicNotes}` : ''}
Return exactly ${safeCount} distinct questions in the JSON response.`;

  const data = await callGeminiJson({
    systemInstruction,
    prompt,
    responseSchema: {
      type: 'OBJECT',
      properties: {
        questions: {
          type: 'ARRAY',
          items: QUESTION_ITEM_SCHEMA,
        },
      },
      required: ['questions'],
    },
  });

  const rawList = Array.isArray(data.questions) ? data.questions : [];
  return rawList.map((raw) => {
    const normalized = normalizeQuestionPayload(raw, exam, subject, chapter);
    if (negativeMarksOverride !== null && Number.isFinite(Number(negativeMarksOverride))) {
      normalized.negativeMarks = Number(negativeMarksOverride);
    }
    return normalized;
  });
}

/**
 * Regenerate or modify a single existing question according to an instruction.
 */
async function regenerateQuestion({ question, instruction = 'Make it slightly harder with fresh numerical values' }) {
  const systemInstruction = `You are an expert NTA exam paper setter. Modify or regenerate the given question strictly following the admin's instruction.
Preserve KaTeX math/chemistry formatting ($...$ / $$...$$).
For MCQ_SINGLE/MCQ_MULTI provide 4 options without A/B/C/D prefixes. For NUMERICAL provide options: [] and a numeric correctAnswer string.`;

  const prompt = `Original Question JSON:
${JSON.stringify({
    exam: question.exam,
    subject: question.subject,
    chapter: question.chapter,
    conceptTag: question.conceptTag,
    difficulty: question.difficulty,
    questionType: question.questionType,
    questionText: question.questionText,
    options: question.options,
    correctAnswer: question.correctAnswer,
    solution: question.solution,
    marks: question.marks,
    negativeMarks: question.negativeMarks,
  })}

Admin instruction: "${instruction}"

Return the updated question in JSON.`;

  const data = await callGeminiJson({
    systemInstruction,
    prompt,
    responseSchema: QUESTION_ITEM_SCHEMA,
  });

  return normalizeQuestionPayload(data, question.exam, question.subject, question.chapter);
}

/**
 * Translate an array of questions (questionText, options, solution) into Hindi while preserving KaTeX formulas.
 */
async function translateTestToHindi({ questions }) {
  if (!Array.isArray(questions) || questions.length === 0) {
    return [];
  }

  const systemInstruction = `You are an expert bilingual translator for Indian NTA JEE/NEET exams.
Translate each question's questionText, options, and solution into natural, accurate academic Hindi (Devanagari script).
CRITICAL: Keep all KaTeX math/chemistry expressions ($...$ and $$...$$), units, and numbers completely intact and unchanged.`;

  const itemsForTranslation = questions.map((q) => ({
    id: String(q._id),
    questionText: q.questionText,
    options: q.options || [],
    solution: q.solution || '',
  }));

  const prompt = `Translate the following ${itemsForTranslation.length} questions to Hindi:
${JSON.stringify(itemsForTranslation)}`;

  const data = await callGeminiJson({
    systemInstruction,
    prompt,
    responseSchema: {
      type: 'OBJECT',
      properties: {
        translations: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              id: { type: 'STRING' },
              questionTextHi: { type: 'STRING' },
              optionsHi: { type: 'ARRAY', items: { type: 'STRING' } },
              solutionHi: { type: 'STRING' },
            },
            required: ['id', 'questionTextHi', 'optionsHi', 'solutionHi'],
          },
        },
      },
      required: ['translations'],
    },
  });

  return Array.isArray(data.translations) ? data.translations : [];
}

async function callGeminiText({ systemInstruction, contents }) {
  const text = await requestGeminiWithFallback({
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents,
    generationConfig: { temperature: 0.5 },
  });
  return text.trim();
}

/**
 * Generate crisp revision notes and formula sheets for a chapter.
 */
async function generateRevisionNotes({ exam = 'JEE_MAIN', subject = 'Physics', chapter = 'Electrostatics' }) {
  const systemInstruction = `You are an expert JEE/NEET mentor creating crisp, high-yield revision notes and formula sheets.
Use KaTeX delimiters ($...$ for inline, $$...$$ for display) for every formula and symbol.`;

  const prompt = `Create a high-yield revision sheet for ${exam.replace('_', ' ')} — Subject: ${subject}, Chapter: ${chapter}.
Include:
1. A concise overview
2. 6-10 essential formulas with variable meanings
3. 3-5 common exam mistakes / traps to avoid.`;

  return callGeminiJson({
    systemInstruction,
    prompt,
    responseSchema: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        overview: { type: 'STRING' },
        keyFormulas: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              formula: { type: 'STRING' },
              note: { type: 'STRING' },
            },
            required: ['name', 'formula', 'note'],
          },
        },
        commonMistakes: { type: 'ARRAY', items: { type: 'STRING' } },
      },
      required: ['title', 'overview', 'keyFormulas', 'commonMistakes'],
    },
  });
}

/**
 * 24x7 AI Doubt Solver & inline question tutor.
 */
async function solveDoubt({ questionContext = null, userMessage, history = [] }) {
  const systemInstruction = `You are Spectrum CBT Tutor for Spectrum Career Institute, Giridih — a patient, rigorous JEE & NEET subject expert (Physics, Chemistry, Mathematics, Biology).
Explain concepts step-by-step, clearly, and concisely. Always wrap mathematical and chemical expressions in KaTeX ($...$ or $$...$$).
If a specific question is provided in context, guide the student through the exact reasoning and why wrong options fail.`;

  const contents = [];

  if (Array.isArray(history)) {
    for (const msg of history.slice(-8)) {
      if (msg && msg.text) {
        contents.push({
          role: msg.role === 'model' ? 'model' : 'user',
          parts: [{ text: String(msg.text) }],
        });
      }
    }
  }

  const contextBlock = questionContext
    ? `Question Context:\nSubject: ${questionContext.subject} | Chapter: ${questionContext.chapter}\nQuestion: ${questionContext.questionText}\nOptions: ${(questionContext.options || []).join(' | ')}\nOfficial Solution: ${questionContext.solution || 'N/A'}\n\nStudent Question: `
    : '';

  contents.push({
    role: 'user',
    parts: [{ text: `${contextBlock}${String(userMessage)}` }],
  });

  return callGeminiText({ systemInstruction, contents });
}

module.exports = {
  generateQuestions,
  regenerateQuestion,
  translateTestToHindi,
  generateRevisionNotes,
  solveDoubt,
};
