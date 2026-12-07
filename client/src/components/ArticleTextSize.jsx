import React, { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';

const STORAGE_KEY = 'devlog_article_text_size';
const MIN = 80;
const MAX = 150;
const STEP = 5;
const DEFAULT = 100;

export function normalizeArticleTextSize(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return DEFAULT;
  if (typeof value === 'string' && !value.trim()) return DEFAULT;
  const number = Number(value);
  if (!Number.isFinite(number)) return DEFAULT;
  return Math.min(MAX, Math.max(MIN, Math.round(number / STEP) * STEP));
}

export function useArticleTextSize() {
  const [value, setValue] = useState(() => {
    try { return normalizeArticleTextSize(window.localStorage.getItem(STORAGE_KEY)); }
    catch { return DEFAULT; }
  });
  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, String(value)); }
    catch { /* Reading controls remain usable when storage is unavailable. */ }
  }, [value]);
  return [value, (next) => setValue(normalizeArticleTextSize(next))];
}

export default function ArticleTextSize({ value, onChange }) {
  return (
    <div className="article-text-size" role="group" aria-label="Article text size controls">
      <span className="article-text-size-label">Text size</span>
      <div className="article-text-size-controls">
        <button type="button" className="btn btn-secondary article-text-step" aria-label="Decrease article text size" disabled={value <= MIN} onClick={() => onChange(value - STEP)}>
          <Minus size={16} aria-hidden="true" />
        </button>
        <input type="range" aria-label="Article text size" aria-valuetext={value + ' percent'} min={MIN} max={MAX} step={STEP} value={value} onChange={(event) => onChange(Number(event.target.value))} />
        <button type="button" className="btn btn-secondary article-text-step" aria-label="Increase article text size" disabled={value >= MAX} onClick={() => onChange(value + STEP)}>
          <Plus size={16} aria-hidden="true" />
        </button>
        <button type="button" className="btn article-text-reset" aria-label="Reset article text size to 100 percent" title="Reset to 100%" onClick={() => onChange(DEFAULT)} disabled={value === DEFAULT}>{value}%</button>
      </div>
    </div>
  );
}
