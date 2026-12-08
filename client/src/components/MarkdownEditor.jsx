import React, { useDeferredValue, useRef, useState } from 'react';
import {
  Eye,
  Pencil,
  Bold,
  Italic,
  Heading2,
  List,
  ListOrdered,
  Quote,
  Code,
  Link as LinkIcon,
  FileText,
  ImagePlus,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import MarkdownContent from './MarkdownContent';
import { normalizeArticleImageUrl } from './ArticleImage';
import { useLocalImagePreview } from '../hooks/useLocalImagePreview';
import { toast } from 'react-toastify';

const toolbar = [
  { label: 'Bold', icon: Bold, before: '**', after: '**', placeholder: 'bold text', shortcut: 'B' },
  { label: 'Italic', icon: Italic, before: '*', after: '*', placeholder: 'italic text', shortcut: 'I' },
  { label: 'Heading', icon: Heading2, before: '## ', after: '', placeholder: 'Heading' },
  { label: 'Bullet list', icon: List, before: '- ', after: '', placeholder: 'List item' },
  { label: 'Numbered list', icon: ListOrdered, before: '1. ', after: '', placeholder: 'List item' },
  { label: 'Quote', icon: Quote, before: '> ', after: '', placeholder: 'Quote' },
  { label: 'Code', icon: Code, before: '`', after: '`', placeholder: 'code' },
  { label: 'Link', icon: LinkIcon, before: '[', after: '](https://example.com)', placeholder: 'link text' },
];

const MarkdownEditor = ({ value = '', onChange, error, onImageUpload, onUploadBusyChange }) => {
  const textareaRef = useRef(null);
  const [preview, setPreview] = useState(false);
  const imageInputRef = useRef(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [showImageUrl, setShowImageUrl] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [imageUrlError, setImageUrlError] = useState('');
  const imageSelection = useRef(null);
  const uploadPending=useRef(false);
  const localPreview=useLocalImagePreview();
  const [imageUploadError,setImageUploadError]=useState('');
  const [showLivePreview,setShowLivePreview]=useState(true);
  const previewValue=useDeferredValue(value);
  const hasImages=/!\[[^\]\r\n]*\]\(https?:\/\//.test(previewValue);
  const mounted=useRef(true);
  React.useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const latest=useRef({value,onChange});
  latest.current={value,onChange};
  const wordCount = value.trim() ? value.trim().split(/\s+/).length : 0;

  const applyFormat = (format) => {
    const input = textareaRef.current;
    if (!input) return;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    const selected = value.slice(start, end) || format.placeholder;
    const next = value.slice(0, start) + format.before + selected + format.after + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      input.focus();
      const selectionStart = start + format.before.length;
      input.setSelectionRange(selectionStart, selectionStart + selected.length);
    });
  };

  const insertImageUrl = () => {
    const url = normalizeArticleImageUrl(imageUrl);
    if (!url) { setImageUrlError('Enter a valid direct HTTP(S) image URL.'); return; }
    const destination = url.replace(/\(/g, '%28').replace(/\)/g, '%29');
    const position = imageSelection.current;
    const start = position?.value === value ? position.start : value.length;
    const end = position?.value === value ? position.end : start;
    const markdown = '![Image](' + destination + ')';
    onChange(value.slice(0, start) + markdown + value.slice(end));
    setShowLivePreview(true);
    setShowImageUrl(false);
    setImageUrl('');
    setImageUrlError('');
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(start + markdown.length, start + markdown.length);
    });
  };

  const insertImage = async event=>{
    const file=event.target.files?.[0];event.target.value='';
    if(!file||!onImageUpload||uploadPending.current)return;
    uploadPending.current=true;setImageUploadError('');setShowLivePreview(true);setUploadingImage(true);onUploadBusyChange?.(true);
    const position=imageSelection.current;
    try{
      localPreview.choose(file);
      const url=normalizeArticleImageUrl(await onImageUpload(file));
      if(!url)throw new Error('Invalid uploaded image URL.');
      if(!mounted.current)return;
      const current=latest.current.value;
      const start=position?.value===current?position.start:current.length;
      const end=position?.value===current?position.end:start;
      const alt=(file.name.replace(/\.[^/.]+$/,'').replace(/[\[\]\r\n\\]/g,'').slice(0,120)||'Image');
      const markdown='!['+alt+']('+url.replace(/\(/g,'%28').replace(/\)/g,'%29')+')';
      const next=current.slice(0,start)+markdown+current.slice(end);
      if(next.length>200000)throw new Error('Article content limit reached.');
      latest.current.onChange(next);

      requestAnimationFrame(()=>{textareaRef.current?.focus();textareaRef.current?.setSelectionRange(start+markdown.length,start+markdown.length);});
    }catch(error){if(mounted.current){const message=error.message||'Image upload failed. Please try again.';setImageUploadError(message);toast.error(message);}}
    finally{uploadPending.current=false;if(mounted.current){localPreview.clear();setUploadingImage(false);onUploadBusyChange?.(false);}}
  };

  return (
    <section className={`markdown-editor ${error ? 'markdown-editor-error' : ''}`} aria-label="Article editor" style={fullscreen ? { position: 'fixed', inset: 12, zIndex: 1000, background: 'var(--bg-main)', display: 'flex', flexDirection: 'column', overflow: 'auto' } : undefined}>
      <div className="markdown-editor-chrome">
        <div className="markdown-editor-toolbar-row">
          <div className="markdown-editor-toolbar-label">
            <FileText size={15} aria-hidden="true" />
            <span>EDITOR</span>
            <span className="markdown-editor-format">Markdown</span>
          </div>
          <div className="markdown-editor-tabs" role="tablist" aria-label="Editor view">
            <button
              type="button"
              role="tab"
              aria-selected={!preview}
              className={`markdown-editor-tab ${!preview ? 'active' : ''}`}
              onClick={() => setPreview(false)}
            >
              <Pencil size={14} /> Write
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={preview}
              className={`markdown-editor-tab ${preview ? 'active' : ''}`}
              onClick={() => setPreview(true)}
            >
              <Eye size={14} /> Preview
            </button>
          </div>
        </div>

        <div className="markdown-editor-toolbar" role="toolbar" aria-label="Article formatting">
          {toolbar.map(({ label, icon: Icon, ...format }) => (
            <button
              key={label}
              type="button"
              className="markdown-tool"
              title={label}
              aria-label={label}
              onClick={() => applyFormat(format)}
              disabled={preview}
            >
              <Icon size={16} strokeWidth={2} />
            </button>
          ))}
          <span className="markdown-toolbar-divider" aria-hidden="true" />
          {onImageUpload && <><button type="button" className="markdown-tool" title="Upload image" aria-label="Upload image" disabled={preview || uploadingImage} onClick={() => { const input=textareaRef.current; imageSelection.current={value,start:input?.selectionStart??value.length,end:input?.selectionEnd??value.length}; imageInputRef.current?.click(); }}><ImagePlus size={16} /></button><input ref={imageInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={insertImage} aria-label="Choose inline article image" hidden /></>}
          <button type="button" className="markdown-tool" title="Insert image URL" aria-label="Insert image URL" aria-expanded={showImageUrl} disabled={preview || uploadingImage} onClick={() => {
            const input = textareaRef.current;
            imageSelection.current = { value, start: input?.selectionStart ?? value.length, end: input?.selectionEnd ?? value.length };
            setShowImageUrl((current) => !current);
            setImageUrlError('');
          }}><ImagePlus size={16} /></button>
          <button type="button" className="markdown-tool" title="Insert table" aria-label="Insert table" disabled={preview} onClick={() => { const input = textareaRef.current; const start = input ? input.selectionStart : value.length; const end = input ? input.selectionEnd : start; const table = "\n| Column 1 | Column 2 |\n| --- | --- |\n| Value | Value |\n"; onChange(value.slice(0, start) + table + value.slice(end)); }}><span aria-hidden="true">▦</span></button>
          <button type="button" className="markdown-tool" title="Insert divider" aria-label="Insert divider" disabled={preview} onClick={() => onChange(value + "\n\n---\n\n")}><span aria-hidden="true">—</span></button>
          <button type="button" className="markdown-tool" title="Toggle fullscreen" aria-label="Toggle fullscreen" onClick={() => setFullscreen((current) => !current)}>{fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>
          <span className="markdown-toolbar-hint">{uploadingImage ? "Uploading image…" : "Select text to format"}</span>
        </div>
      </div>

      {showImageUrl && !preview && <div className="markdown-image-url-panel">
        <label className="form-label">Direct image URL<input className="form-input" type="url" value={imageUrl} onChange={(event) => { setImageUrl(event.target.value); setImageUrlError(''); }} placeholder="https://example.com/diagram.png" /></label>
        {imageUrlError && <p className="form-error" role="alert">{imageUrlError}</p>}
        <div className="markdown-image-url-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={insertImageUrl}>Insert image</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setShowImageUrl(false); setImageUrlError(''); }}>Cancel</button>
        </div>
      </div>}
      {preview ? (
        <div className="markdown-preview" role="tabpanel" aria-label="Article preview">
          {value.trim() ? (
            <MarkdownContent content={value} />
          ) : (
            <div className="markdown-empty">
              <FileText size={24} />
              <strong>Your preview will appear here</strong>
              <span>Start writing to see how your article will look.</span>
            </div>
          )}
        </div>
      ) : (
        <textarea
          ref={textareaRef}
          className="markdown-input"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Start writing your article... Use Markdown to format headings, lists, code, and links."
          aria-label="Article content"
          aria-invalid={Boolean(error)}
          spellCheck="true"
          onKeyDown={(event) => { if (!(event.ctrlKey || event.metaKey)) return; const key = event.key.toLowerCase(); if (key === "b" || key === "i") { event.preventDefault(); applyFormat(toolbar[key === "b" ? 0 : 1]); } }}
        />
      )}

      {uploadingImage && <div className="inline-upload-preview" aria-busy="true">
        <div className="inline-upload-preview-heading"><strong role="status">Uploading selected image…</strong></div>
        {localPreview.src && <img src={localPreview.src} alt="Selected inline image preview"/>}
      </div>}
      {imageUploadError && <p className="form-error inline-image-upload-error" role="alert">{imageUploadError}</p>}
      {!preview && hasImages && <section className="inline-upload-preview article-live-writing-preview" aria-label="Live article preview">
        <div className="inline-upload-preview-heading">
          <strong>Live article preview</strong>
          <button type="button" className="btn btn-secondary btn-sm" aria-expanded={showLivePreview} onClick={()=>setShowLivePreview(v=>!v)}>{showLivePreview?'Hide preview':'Show preview'}</button>
        </div>
        {showLivePreview && <div className="markdown-preview writing-preview-content"><MarkdownContent content={previewValue}/></div>}
      </section>}
      <div className="markdown-editor-footer">
        <span className="markdown-editor-footer-hint">
          <span className="markdown-status-dot" />
          Markdown supported
        </span>
        <span className="markdown-editor-counts">
          <strong>{wordCount}</strong> words
          <span className="markdown-count-separator">·</span>
          <strong>{value.length}</strong> characters
        </span>
      </div>
    </section>
  );
};

export default MarkdownEditor;
