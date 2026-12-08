import React,{useState} from 'react';
import {Camera} from 'lucide-react';
export default function ProfileCover({src,onEdit}){
  const [failed,setFailed]=useState('');
  return <div className="profile-cover-banner">
    {src&&failed!==src&&<img src={src} alt="Profile cover picture" onError={()=>setFailed(src)} referrerPolicy="no-referrer"/>}
    {onEdit&&<button type="button" className="btn btn-secondary btn-sm profile-cover-edit" onClick={onEdit}><Camera size={16}/> Change cover picture</button>}
  </div>;
}
