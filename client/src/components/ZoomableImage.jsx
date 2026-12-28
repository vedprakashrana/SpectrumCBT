import { useState } from 'react';
import { X, ZoomIn } from 'lucide-react';
import { API_BASE_URL } from '../services/api';

function resolveImageSrc(src) {
  if (!src) return '';
  if (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('data:')) {
    return src;
  }
  if (src.startsWith('/') && API_BASE_URL.startsWith('http')) {
    try {
      return `${new URL(API_BASE_URL).origin}${src}`;
    } catch {
      return src;
    }
  }
  return src;
}

export default function ZoomableImage({ src, alt = 'Diagram', className = 'max-h-60' }) {
  const [open, setOpen] = useState(false);

  if (!src) return null;
  const resolvedSrc = resolveImageSrc(src);

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className="group relative inline-block overflow-hidden rounded-xl border border-slate-200 bg-white p-1 text-left transition hover:border-cyan-400"
        title="Click to zoom"
      >
        <img src={resolvedSrc} alt={alt} className={`${className} w-auto object-contain rounded-lg`} />
        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-slate-900/75 px-2 py-0.5 text-[10px] font-semibold text-white opacity-0 transition group-hover:opacity-100">
          <ZoomIn className="h-3 w-3" /> Zoom
        </span>
      </button>

      {open && (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-4xl rounded-2xl bg-white p-3 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute -right-3 -top-3 rounded-full bg-slate-900 p-1.5 text-white shadow-md hover:bg-slate-700"
              aria-label="Close zoom"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={resolvedSrc}
              alt={alt}
              className="max-h-[84vh] w-auto max-w-full object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </>
  );
}
