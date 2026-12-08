import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Share2, Link2, MessageCircle, Globe, Camera, Mail, BookOpen, Send, Smartphone } from 'lucide-react';

export function buildShareLinks(path,title,origin) {
  // Only share canonical local public routes, never the current search/hash or private paths.
  if(typeof path!=='string'||!/^\/(?:posts|users)\/[A-Za-z0-9_-]+$/.test(path)||path==='/posts/new')return null;
  let base;
  try { base=new URL(origin); } catch { return null; }
  if(!['http:','https:'].includes(base.protocol)||base.username||base.password)return null;
  const url=new URL(path,base.origin).href;
  const text=String(title||'DevLog').replace(/[\r\n]+/g,' ').slice(0,300);
  const encoded=encodeURIComponent(text+'\n'+url), u=encodeURIComponent(url), t=encodeURIComponent(text);
  return {url,text,whatsapp:'https://wa.me/?text='+encoded,facebook:'https://www.facebook.com/sharer/sharer.php?u='+u,linkedin:'https://www.linkedin.com/sharing/share-offsite/?url='+u,telegram:'https://t.me/share/url?url='+u+'&text='+t,x:'https://twitter.com/intent/tweet?url='+u+'&text='+t,sms:'sms:?body='+encoded,email:'mailto:?subject='+t+'&body='+encoded};
}
export default function ShareMenu({path,title}) {
  const id=useId(), root=useRef(null), trigger=useRef(null), panel=useRef(null);
  const [open,setOpen]=useState(false),[notice,setNotice]=useState('');
  const links=buildShareLinks(path,title,window.location.origin);
  useEffect(()=>{
    if(!open)return;
    const outside=event=>{if(!root.current?.contains(event.target)&&!panel.current?.contains(event.target))setOpen(false);};
    const escape=event=>{if(event.key==='Escape'){setOpen(false);trigger.current?.focus();}};
    panel.current?.querySelector('a,button')?.focus();
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
  },[open]);
  if(!links)return null;
  const copy=async(label='Link copied. Paste it wherever you want to share.')=>{
    try {await navigator.clipboard.writeText(links.url);setNotice(label);}
    catch {setNotice('Select and copy the link below.');}
  };
  const native=async()=>{
    if(typeof navigator.share!=='function'){setNotice('Device sharing is unavailable. Use a sharing option or copy the link.');return;}
    try{await navigator.share({title:links.text,url:links.url});}
    catch(error){if(error.name!=='AbortError')setNotice('Device sharing unavailable. Use a sharing option or copy the link.');}
  };
  const choices=[['WhatsApp',MessageCircle,links.whatsapp],['Facebook',Globe,links.facebook],['LinkedIn',BookOpen,links.linkedin],['Telegram',Send,links.telegram],['X',Share2,links.x],['SMS / Messages',Smartphone,links.sms],['Email',Mail,links.email]];
  return <div ref={root} className="share-menu-root">
    <button ref={trigger} type="button" className="btn btn-secondary btn-sm share-trigger" aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>{setOpen(v=>!v);setNotice('');}}><Share2 size={16} aria-hidden="true"/> Share</button>
    {open&&createPortal(<section ref={panel} id={id} className="share-menu-panel" aria-label="Sharing options">
      <h3>Share via</h3>
      <div className="share-options">{choices.map(([label,Icon,href])=><a key={label} className="share-option" href={href} {...(href.startsWith('https:')?{target:'_blank',rel:'noopener noreferrer'}:{})}><Icon size={18} aria-hidden="true"/>{label}</a>)}
        <button type="button" className="share-option" onClick={()=>copy('Link copied. Open Instagram and paste into a message or story link.') }><Camera size={18} aria-hidden="true"/>Instagram (copy link)</button>
        <button type="button" className="share-option" onClick={native}><Smartphone size={18} aria-hidden="true"/>More apps / Messenger</button>
      </div>
      <label className="form-label">Public link<input className="form-input" readOnly value={links.url} onFocus={event=>event.target.select()}/></label>
      <button type="button" className="btn btn-primary btn-sm" onClick={()=>copy()}><Link2 size={16} aria-hidden="true"/> Copy link</button>
      {notice&&<p role="status" className="field-hint">{notice}</p>}
    </section>,document.body)}
  </div>;
}
