import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import apiClient from '../api/client';
import { ProfileLink, UserAvatar } from './PublicIdentity';
export default function MyConnections({userId}) {
  return userId?<ConnectionPanel key={userId} userId={userId}/>:null;
}
function ConnectionPanel({userId}) {
  const [direction,setDirection]=useState('followers');
  const [page,setPage]=useState(1);
  const get=(kind,p,signal)=>apiClient.get('/users/me/connections/'+kind,{params:{page:p},signal}).then(res=>res.data);
  const followers=useQuery({queryKey:['my-connections',userId,'followers',direction==='followers'?page:1],queryFn:({signal})=>get('followers',direction==='followers'?page:1,signal),retry:false});
  const following=useQuery({queryKey:['my-connections',userId,'following',direction==='following'?page:1],queryFn:({signal})=>get('following',direction==='following'?page:1,signal),retry:false});
  const active=direction==='followers'?followers:following;
  const select=kind=>{setDirection(kind);setPage(1);};
  return <section className="card my-connections" aria-label="My connections">
    <h2><Users size={20} aria-hidden="true"/> My connections</h2>
    <div className="connection-switch" role="group" aria-label="Connection list">
      <button type="button" aria-pressed={direction==='followers'} className="btn btn-secondary" onClick={()=>select('followers')}>Followers ({followers.data?.pagination.total??'—'})</button>
      <button type="button" aria-pressed={direction==='following'} className="btn btn-secondary" onClick={()=>select('following')}>Following ({following.data?.pagination.total??'—'})</button>
    </div>
    {active.isPending?<p role="status">Loading connections…</p>:active.isError?<div role="alert">Unable to load connections. <button className="btn btn-secondary btn-sm" onClick={()=>active.refetch()}>Retry</button></div>:active.data?.people.length===0?<p>{direction==='followers'?'No followers yet.':'You are not following anyone yet.'}</p>:<ul className="connection-list">{active.data?.people.map(person=><li key={person._id}><UserAvatar user={person}/><div><ProfileLink user={person}>{person.displayName||person.username}</ProfileLink><small>@{person.username}</small>{person.headline&&<small>{person.headline}</small>}</div><ProfileLink user={person} className="btn btn-secondary btn-sm">View profile</ProfileLink></li>)}</ul>}
    {active.data?.pagination.totalPages>1&&<nav aria-label="Connections pagination" className="public-profile-pagination"><button className="btn btn-secondary btn-sm" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page} of {active.data.pagination.totalPages}</span><button className="btn btn-secondary btn-sm" disabled={page>=active.data.pagination.totalPages} onClick={()=>setPage(p=>p+1)}>Next</button></nav>}
  </section>;
}
