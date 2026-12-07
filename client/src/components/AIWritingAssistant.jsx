import React, { useId, useRef, useState } from 'react';
import { Sparkles, Loader2, ChevronDown, Plus, Copy, X, RefreshCw } from 'lucide-react';
import apiClient from '../api/client';

const actions = [
  ['generate', 'Generate article from prompt'],
  ['improve', 'Improve writing'],
  ['summarize', 'Summarize'],
  ['outline', 'Create outline'],
  ['titles', 'Suggest titles'],
  ['translate', 'Translate'],
];

export default function AIWritingAssistant({ content = '', onChange, disabled = false }) {
  const id = useId();
  const [action, setAction] = useState(content.trim() ? 'improve' : 'generate');
  const [prompt, setPrompt] = useState('');
  const [targetLanguage, setTargetLanguage] = useState('Spanish');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const source = action === 'generate' ? prompt : content;
  const maxLength = action === 'generate' ? 4000 : 20000;
  const valid = source.trim().length >= 10 && source.length <= maxLength &&
    (action !== 'translate' || targetLanguage.trim().length >= 2);
  const stale = Boolean(result && result.content !== content);
  const appended = result ? (content.trim() ? content + '\n\n' : content) + result.output : '';
  const replaceAllowed = result && ['generate', 'improve', 'translate'].includes(result.action);

  const generate = async () => {
    if (disabled || pending.current || !valid) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    setResult(null);
    try {
      const payload = action === 'generate' ? { action, prompt } : {
        action, content, ...(action === 'translate' ? { targetLanguage } : {}),
      };
      const response = await apiClient.post('/ai/assist', payload);
      const output = response.data?.output;
      if (typeof output !== 'string' || !output.trim()) throw new Error('AI returned an empty suggestion. Try again.');
      setResult({ output: output.trim(), action, content });
    } catch (err) {
      setError(err.message || 'AI assistance is unavailable. Please try again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  const apply = (value) => {
    if (disabled || value.length > 200000) return;
    onChange(value);
    setResult(null);
    setNotice('Suggestion added to your article. Review it before publishing.');
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(result.output);
      setNotice('Suggestion copied.');
      setError('');
    } catch {
      setError('Could not copy automatically. Select and copy the suggestion instead.');
    }
  };

  return (
    <section className="ai-writing-assistant" aria-label="AI writing assistant" aria-busy={busy}>
      <header className="ai-writing-heading">
        <Sparkles size={20} aria-hidden="true" />
        <div><h3>AI writing assistant</h3><p>Generate, refine or extend your article. Review suggestions before applying.</p></div>
      </header>
      <div className="ai-writing-controls">
        <div className="ai-writing-field">
          <label className="form-label" htmlFor={id + '-action'}>Writing action</label>
          <div className="ai-writing-select">
          <select id={id + '-action'} className="form-input" value={action} disabled={busy || disabled} onChange={(event) => { setAction(event.target.value); setResult(null); setError(''); setNotice(''); }}>
            {actions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <ChevronDown size={16} aria-hidden="true" />
          </div>
        </div>
        {action === 'translate' && <div className="ai-writing-field">
          <label className="form-label" htmlFor={id + '-language'}>Target language</label>
          <input id={id + '-language'} className="form-input" value={targetLanguage} onChange={(event) => setTargetLanguage(event.target.value)} maxLength={60} disabled={busy || disabled} />
        </div>}
        {action === 'generate' && <div className="ai-writing-field ai-writing-brief">
          <label className="form-label" htmlFor={id + '-prompt'}>What would you like to write about?</label>
          <textarea id={id + '-prompt'} className="form-textarea" rows={3} maxLength={4000} value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="e.g. Explain React performance optimization with examples" disabled={busy || disabled} />
        </div>}
        <button type="button" className="btn editor-action ai-generate-action" onClick={generate} disabled={busy || disabled || !valid} aria-busy={busy}>
          {busy ? <Loader2 size={17} className="editor-action-spinner" aria-hidden="true" /> : <Sparkles size={17} aria-hidden="true" />}
          <span>{busy ? 'Generating…' : 'Generate suggestion'}</span>
        </button>
      </div>
      <p className="field-hint">{action === 'generate' ? 'Enter a writing brief of 10–4,000 characters. Your existing article is not sent for this action.' : 'Requires 10–20,000 characters of article content.'} Text used for generation is sent to the configured AI provider.</p>
      {busy && <p role="status" className="field-hint">Generating your suggestion…</p>}
      {error && <p role="alert" className="form-error">{error}</p>}
      {notice && <p role="status" className="field-hint">{notice}</p>}
      {result && <div className="ai-writing-result">
        <label className="form-label" htmlFor={id + '-result'}>AI suggestion</label>
        <textarea id={id + '-result'} className="form-textarea" rows={8} value={result.output} readOnly />
        {stale && <p role="status" className="field-hint">The article changed while this suggestion was being prepared. You can append it, or generate again before replacing content.</p>}
        <div className="ai-writing-actions">
          {result.action !== 'titles' && <button type="button" className="btn btn-primary editor-action" disabled={disabled || appended.length > 200000} onClick={() => apply(appended)}><Plus size={16} aria-hidden="true" /> Add to article</button>}
          {replaceAllowed && Boolean(content.trim()) && <button type="button" className="btn btn-secondary editor-action" disabled={disabled || stale || result.output.length > 200000} onClick={() => apply(result.output)}><RefreshCw size={16} aria-hidden="true" /> Replace article content</button>}
          <button type="button" className="btn btn-secondary editor-action" onClick={copy}><Copy size={16} aria-hidden="true" /> Copy suggestion</button>
          <button type="button" className="btn editor-action editor-cancel-action" onClick={() => { setResult(null); setNotice(''); setError(''); }}><X size={16} aria-hidden="true" /> Discard</button>
        </div>
        {result.action !== 'titles' && appended.length > 200000 && <p className="form-error">Adding this suggestion would exceed the article's 200,000 character limit.</p>}
      </div>}
    </section>
  );
}
