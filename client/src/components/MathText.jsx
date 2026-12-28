import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

function renderMathSegment(latex, displayMode) {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return latex;
  }
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Renders plain text mixed with $$...$$ display math and $...$ inline math via KaTeX.
 */
export default function MathText({ text, className = '' }) {
  const html = useMemo(() => {
    if (!text) return '';
    const input = String(text);
    const regex = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;
    let lastIndex = 0;
    const parts = [];
    let match;

    while ((match = regex.exec(input)) !== null) {
      if (match.index > lastIndex) {
        parts.push(escapeHtml(input.slice(lastIndex, match.index)));
      }
      const token = match[0];
      if (token.startsWith('$$') && token.endsWith('$$')) {
        parts.push(renderMathSegment(token.slice(2, -2).trim(), true));
      } else {
        parts.push(renderMathSegment(token.slice(1, -1).trim(), false));
      }
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < input.length) {
      parts.push(escapeHtml(input.slice(lastIndex)));
    }

    return parts.join('').replace(/\n/g, '<br />');
  }, [text]);

  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
