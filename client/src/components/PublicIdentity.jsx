import React, { useState } from 'react';
import { Link } from 'react-router-dom';
export const profilePath = username => typeof username === 'string' && /^[A-Za-z0-9_]{3,30}$/.test(username) ? '/users/' + encodeURIComponent(username) : null;

export function ProfileLink({ user, children, className = '', ...props }) {
  const path = profilePath(user?.username);
  if (!path) return <span className={className}>{children}</span>;
  return <Link {...props} className={'profile-link ' + className} to={path} onClick={event => event.stopPropagation()}>{children}</Link>;
}
export function UserAvatar({ user, className = '', linked = true }) {
  const [failed, setFailed] = useState('');
  const avatar = user?.avatar;
  const body = avatar && failed !== avatar ? <img src={avatar} alt="" onError={() => setFailed(avatar)} /> : (user?.username?.charAt(0).toUpperCase() || 'U');
  return linked ? <ProfileLink user={user} className={'fb-avatar profile-avatar ' + className} aria-label={'View profile of ' + (user?.username || 'user')}>{body}</ProfileLink> : <span className={'fb-avatar profile-avatar ' + className} aria-hidden="true">{body}</span>;
}
export function MentionText({ text = '' }) {
  const content = String(text || '');
  const matches = [...content.matchAll(/(?<![A-Za-z0-9_@.+-])@([A-Za-z0-9_]{3,30})(?![A-Za-z0-9_])/g)];
  let offset = 0;
  const parts = [];
  for (const match of matches) {
    parts.push(content.slice(offset, match.index));
    parts.push(<ProfileLink key={match.index} user={{ username: match[1] }} className="mention-link">{match[0]}</ProfileLink>);
    offset = match.index + match[0].length;
  }
  parts.push(content.slice(offset));
  return <>{parts}</>;
}
