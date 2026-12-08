import React from 'react';
import { MapPin, Globe } from 'lucide-react';
export function safeProfileWebsite(value) {
  try { const url=new URL(value); return url.protocol==='https:'&&!url.username&&!url.password?url.href:null; }catch{return null;}
}
export default function ProfileDetails({user}) {
  const website=safeProfileWebsite(user?.website);
  return <div className="profile-personal-details">
    {user?.headline&&<p>{user.headline}</p>}
    {user?.location&&<span><MapPin size={15} aria-hidden="true"/>{user.location}</span>}
    {website&&<a href={website} target="_blank" rel="noopener noreferrer"><Globe size={15} aria-hidden="true"/>Website</a>}
  </div>;
}
