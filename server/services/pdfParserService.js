const { PDFParse } = require('pdf-parse');

async function extractTextFromPdf(buffer) {
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    return (result?.text || '').replace(/\r\n/g, '\n');
  } finally {
    await parser.destroy().catch(() => {});
  }
}

function detectSubjectFromLine(line) {
  const upper = line.trim().toUpperCase();
  if (/^(SECTION|PART)?\s*[:\-]?\s*PHYSICS\b/.test(upper)) return 'Physics';
  if (/^(SECTION|PART)?\s*[:\-]?\s*CHEMISTRY\b/.test(upper)) return 'Chemistry';
  if (/^(SECTION|PART)?\s*[:\-]?\s*(MATHEMATICS|MATHS)\b/.test(upper)) return 'Mathematics';
  if (/^(SECTION|PART)?\s*[:\-]?\s*BOTANY\b/.test(upper)) return 'Botany';
  if (/^(SECTION|PART)?\s*[:\-]?\s*ZOOLOGY\b/.test(upper)) return 'Zoology';
  if (/^(SECTION|PART)?\s*[:\-]?\s*BIOLOGY\b/.test(upper)) return 'Biology';
  return null;
}

function normalizeAnswerKey(rawAns, hasOptions) {
  if (!rawAns) return hasOptions ? 'A' : 0;
  const cleaned = String(rawAns).trim().toUpperCase();
  if (hasOptions) {
    const mapNum = { '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
    const matchLetter = cleaned.match(/[A-D]/);
    if (matchLetter) return matchLetter[0];
    const matchDigit = cleaned.match(/[1-4]/);
    if (matchDigit) return mapNum[matchDigit[0]];
    return 'A';
  }
  const num = Number(cleaned.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(num) ? num : 0;
}

function parseSingleBlock(blockText, { exam, subject, chapter }) {
  let working = blockText.trim();

  // Extract solution if present
  let solution = '';
  const solMatch = working.match(/(?:^|\n)\s*(?:Sol(?:ution)?|Explanation)\s*[:.\-]\s*([\s\S]+)$/i);
  if (solMatch) {
    solution = solMatch[1].trim();
    working = working.slice(0, solMatch.index).trim();
  }

  // Extract answer if present
  let rawAns = '';
  const ansMatch = working.match(/(?:^|\n)\s*(?:Ans(?:wer)?|Key)\s*[:.\-]\s*\(?([A-D1-4]|[+-]?\d+(?:\.\d+)?)\)?/i);
  if (ansMatch) {
    rawAns = ansMatch[1];
    working = working.slice(0, ansMatch.index).trim();
  }

  // Try extracting 4 options: (A)...(B)...(C)...(D)... or A)...B)...C)...D)... or (1)...(2)...(3)...(4)...
  let options = [];
  let questionText = working;

  const letterOptRegex = /(?:^|\s)\(?([A-D])[\)\.]\s+([\s\S]*?)(?=(?:\s\(?[A-D][\)\.]\s+)|$)/g;
  const letterMatches = [...working.matchAll(letterOptRegex)];

  if (letterMatches.length >= 4) {
    const firstIdx = letterMatches[0].index;
    questionText = working.slice(0, firstIdx).trim();
    options = letterMatches.slice(0, 4).map((m) => m[2].trim());
  } else {
    const numOptRegex = /(?:^|\n)\s*\(?([1-4])[\)\.]\s+([\s\S]*?)(?=(?:\s*\n\s*\(?[1-4][\)\.]\s+)|$)/g;
    const numMatches = [...working.matchAll(numOptRegex)];
    if (numMatches.length >= 4) {
      const firstIdx = numMatches[0].index;
      questionText = working.slice(0, firstIdx).trim();
      options = numMatches.slice(0, 4).map((m) => m[2].trim());
    }
  }

  const hasOptions = options.length === 4;
  const questionType = hasOptions ? 'MCQ_SINGLE' : 'NUMERICAL';
  const correctAnswer = normalizeAnswerKey(rawAns, hasOptions);

  return {
    exam,
    subject,
    chapter,
    conceptTag: 'PYQ / PDF Import',
    difficulty: 'medium',
    questionType,
    questionText: questionText || working,
    options: hasOptions ? options : [],
    correctAnswer,
    solution,
    marks: 4,
    negativeMarks: 1,
    isAiGenerated: false,
  };
}

/**
 * Parses numbered questions from extracted PDF text locally with ZERO AI API calls.
 */
function parseQuestionsLocally({
  text,
  exam = 'JEE_MAIN',
  defaultSubject = 'Physics',
  defaultChapter = 'PYQ / Imported Paper',
}) {
  const lines = text.split('\n');
  const blocks = [];
  let currentSubject = defaultSubject;
  let currentLines = [];

  const qStartRegex = /^(?:Q\.?\s*)?(\d{1,3})\s*[\.\)]\s+(.*)$/i;

  for (const line of lines) {
    const detectedSubj = detectSubjectFromLine(line);
    if (detectedSubj) {
      if (currentLines.length > 0) {
        blocks.push({ subject: currentSubject, text: currentLines.join('\n') });
        currentLines = [];
      }
      currentSubject = detectedSubj;
      continue;
    }

    const qMatch = line.trim().match(qStartRegex);
    if (qMatch) {
      if (currentLines.length > 0) {
        blocks.push({ subject: currentSubject, text: currentLines.join('\n') });
      }
      currentLines = [qMatch[2]];
    } else if (currentLines.length > 0) {
      currentLines.push(line);
    }
  }

  if (currentLines.length > 0) {
    blocks.push({ subject: currentSubject, text: currentLines.join('\n') });
  }

  return blocks
    .map((b) =>
      parseSingleBlock(b.text, {
        exam,
        subject: b.subject,
        chapter: defaultChapter,
      })
    )
    .filter((q) => q.questionText && q.questionText.length > 4);
}

module.exports = {
  extractTextFromPdf,
  parseQuestionsLocally,
};
