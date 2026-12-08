import React, { forwardRef, useEffect, useId, useRef, useState } from 'react';
import apiClient from '../api/client';
import { UserAvatar } from './PublicIdentity';

export function mentionAtCursor(text, cursor) {
  const before = text.slice(0, cursor);
  const match = before.match(/(?<![A-Za-z0-9_@.+-])@([A-Za-z0-9_]{0,30})$/);
  if (!match) return null;
  const end = cursor + (text.slice(cursor).match(/^[A-Za-z0-9_]*/)?.[0].length || 0);
  return { query: match[1], start: cursor - match[0].length, end };
}
export function insertMention(text, token, username) {
  if (!token || !/^[A-Za-z0-9_]{3,30}$/.test(username)) return null;
  const inserted = text.slice(0, token.start) + '@' + username + ' ' + text.slice(token.end).replace(/^ /, '');
  return inserted.length <= 1000 ? { text: inserted, cursor: token.start + username.length + 2 } : null;
}

const MentionInput = forwardRef(function MentionInput({ value = '', onChange, onBlur, className = '', disabled, rows = 2, initialUsers = [], ...props }, forwardedRef) {
  const id = useId();
  const field = useRef(null);
  const [token, setToken] = useState(null);
  const [results, setResults] = useState([]);
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState(0);
  const query = token?.query;
  const open = token !== null && !disabled;
  // Immediate contextual suggestions at @; server lookup after two characters.
  const candidates = query?.length >= 2 ? results : initialUsers;
  const currentResults = [...new Map(candidates.filter(user => user && typeof user.username === 'string' && /^[A-Za-z0-9_]{3,30}$/.test(user.username) && user.username.startsWith(query || '')).map(user => [user.username,user])).values()].slice(0,8);
  useEffect(() => {
    setResults([]); setSelected(0);
    if (!open || query.length < 2) { setStatus(''); return; }
    const controller = new AbortController();
    let active = true;
    setStatus('Searching users…');
    const timer = setTimeout(async () => {
      try {
        const response = await apiClient.get('/users/suggestions', { params: { q: query }, signal: controller.signal });
        if (!active) return;
        const users = Array.isArray(response.data) ? response.data : [];
        setResults(users.filter(user => typeof user.username === 'string' && /^[A-Za-z0-9_]{3,30}$/.test(user.username)));
        setStatus(users.length ? '' : 'No matching users');
      } catch {
        if (active) setStatus('Suggestions unavailable. You can still type a username.');
      }
    }, 250);
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [open, query]);
  const updateToken = element => setToken(mentionAtCursor(element.value, element.selectionStart ?? element.value.length));
  const choose = user => {
    const next = insertMention(value, token, user.username);
    if (!next) { setStatus('Comment character limit reached.'); return; }
    onChange(next.text); setToken(null);
    requestAnimationFrame(() => { field.current?.focus(); field.current?.setSelectionRange(next.cursor, next.cursor); });
  };
  const handleKeys = event => {
    if (!open) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setToken(null); return; }
    if (!currentResults.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      setSelected(i => (i + direction + currentResults.length) % currentResults.length);
    } else if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault(); choose(currentResults[selected] || currentResults[0]);
    }
  };
  return <div className="mention-input-wrap">
    <textarea {...props} ref={element => { field.current = element; if(typeof forwardedRef==='function')forwardedRef(element); else if(forwardedRef)forwardedRef.current=element; }}
      className={'fb-composer-input ' + className} rows={rows} maxLength={1000} value={value} disabled={disabled}
      aria-autocomplete="list" aria-controls={open && currentResults.length ? id + '-list' : undefined}
      aria-activedescendant={open && currentResults[selected] ? id + '-option-' + selected : undefined}
      onChange={event => { onChange(event.target.value); updateToken(event.target); }}
      onClick={event => updateToken(event.currentTarget)} onKeyUp={event => { if(!['ArrowUp','ArrowDown','Enter','Escape'].includes(event.key))updateToken(event.currentTarget); }}
      onKeyDown={handleKeys} onBlur={event => { setToken(null); onBlur?.(event); }} />
    {open && <div className="mention-popover">
      {currentResults.length > 0 ? <div id={id + '-list'} role="listbox" aria-label="Mention suggestions">
        {currentResults.map((user,i)=><div key={user._id} id={id + '-option-' + i} role="option" aria-selected={i===selected} className={'mention-option ' + (i===selected?'active':'')} onPointerDown={event=>event.preventDefault()} onMouseDown={event=>event.preventDefault()} onClick={()=>choose(user)}>
          <UserAvatar user={user} linked={false} className="fb-avatar-sm"/><span>@{user.username}</span>
        </div>)}
      </div> : <p role="status">{query.length < 2 ? 'Type at least 2 username characters' : status || 'Searching users…'}</p>}
    </div>}
  </div>;
});
export default MentionInput;
