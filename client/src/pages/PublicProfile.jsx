import React, { useEffect, useState, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus, UserCheck, BookOpen, Users, ArrowLeft, Loader2 } from 'lucide-react';
import apiClient from '../api/client';
import { useAuth } from '../context/AuthContext';
import { UserAvatar } from '../components/PublicIdentity';
import SEO from '../components/SEO';
import ShareMenu from '../components/ShareMenu';
import ProfileDetails from '../components/ProfileDetails';
import ProfileCover from '../components/ProfileCover';

export default function PublicProfile() {
  const { username } = useParams();
  return <PublicProfileDetails key={username} username={username}/>;
}
function PublicProfileDetails({ username }) {
  const { user, isAuthenticated } = useAuth();
  const client = useQueryClient();
  const [page,setPage] = useState(1);
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  const pending = useRef(false);
  const query = useQuery({queryKey:['public-profile',username,page],queryFn:({signal})=>apiClient.get('/users/profile/'+encodeURIComponent(username),{params:{page},signal}).then(r=>r.data),retry:false});
  const profile=query.data;
  const id=profile?.user?._id;
  const own=Boolean(user && id && String(user._id)===String(id));
  const follow=useQuery({queryKey:['public-follow',id,user?._id||'anonymous'],enabled:Boolean(id),queryFn:({signal})=>apiClient.get('/community/authors/'+encodeURIComponent(id)+'/follow-status',{signal}).then(r=>r.data),retry:false});
  useEffect(()=>{setNotice('');},[page]);
  const toggle=async()=>{
    if(!isAuthenticated||own||!id||pending.current)return;
    pending.current=true;setBusy(true);setNotice('');
    try {
      const response=await apiClient.post('/community/authors/'+encodeURIComponent(id)+'/follow',{});
      client.setQueryData(['public-follow',id,user?._id||'anonymous'],response.data);
      client.invalidateQueries({queryKey:['public-profile',username]});
      client.invalidateQueries({queryKey:['my-connections',user?._id]});
      setNotice(response.data.following?'You are now following this author.':'Author unfollowed.');
    } catch(error){setNotice(error.message||'Unable to update follow status.');}
    finally{pending.current=false;setBusy(false);}
  };
  if(query.isPending)return <section className="container-narrow public-profile-page"><SEO title="Loading profile" noIndex/><p role="status">Loading profile…</p></section>;
  if(query.isError||!profile)return <section className="container-narrow public-profile-page"><SEO title="Profile unavailable" noIndex/><h1>{query.error?.status===404?'Profile not found':'Profile unavailable'}</h1><p>This profile may no longer be available.</p><button className="btn btn-secondary" onClick={()=>query.refetch()}>Try again</button> <Link to="/">Explore articles</Link></section>;
  return <section className="container-narrow public-profile-page">
    <SEO title={profile.user.username+' — Developer profile'} description={profile.user.bio||'Explore published articles by '+profile.user.username} noIndex/>
    <Link to="/" className="profile-back"><ArrowLeft size={16}/> Explore articles</Link>
    <ProfileCover src={profile.user.coverPhoto}/>
    <header className="card public-profile-header">
      <UserAvatar user={profile.user} linked={false} className="public-profile-avatar"/>
      <div className="public-profile-info"><h1>{profile.user.displayName||profile.user.username}</h1><p className="public-profile-handle">@{profile.user.username}</p><ProfileDetails user={profile.user}/><p>{profile.user.bio||'No bio added yet.'}</p><small>Joined {new Date(profile.user.createdAt).toLocaleDateString(undefined,{month:'long',year:'numeric'})}</small></div>
      <div className="public-profile-actions">
        {own?<Link className="btn btn-secondary" to="/profile">Edit my profile</Link>:isAuthenticated?<button type="button" className={'btn '+(follow.data?.following?'btn-secondary':'btn-primary')} onClick={toggle} disabled={busy||follow.isPending||follow.isError}>{busy?<Loader2 className="spin" size={16}/>:follow.data?.following?<UserCheck size={16}/>:<UserPlus size={16}/>} {busy?'Updating…':follow.data?.following?'Unfollow':'Follow'}</button>:<Link to="/login" className="btn btn-primary"><UserPlus size={16}/> Sign in to follow</Link>}
        <ShareMenu path={'/users/'+encodeURIComponent(profile.user.username)} title={(profile.user.displayName||profile.user.username)+' on DevLog'}/>
      </div>
      {follow.isError&&isAuthenticated&&!own&&<button className="btn btn-secondary btn-sm" onClick={()=>follow.refetch()}>Retry follow status</button>}
      {notice&&<p className="public-profile-notice" role="status">{notice}</p>}
      <div className="public-profile-stats"><span><BookOpen size={16}/><strong>{profile.stats.articles}</strong> Articles</span><span><Users size={16}/><strong>{follow.data?.followers??profile.stats.followers}</strong> Followers</span><span><strong>{profile.stats.following}</strong> Following</span></div>
    </header>
    <h2 className="public-profile-section-title">Published articles</h2>
    {profile.articles.length===0?<p className="card public-profile-empty">No published articles yet.</p>:<div className="public-profile-articles">{profile.articles.map(article=><article key={article._id} className="card public-profile-article"><Link to={'/posts/'+encodeURIComponent(article.slug||article._id)}><h3>{article.title}</h3></Link><p>{article.excerpt}</p><small>{new Date(article.publishedAt||article.createdAt).toLocaleDateString()}</small></article>)}</div>}
    {profile.pagination.totalPages>1&&<nav className="public-profile-pagination" aria-label="Article pagination"><button className="btn btn-secondary" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page} of {profile.pagination.totalPages}</span><button className="btn btn-secondary" disabled={page>=profile.pagination.totalPages} onClick={()=>setPage(p=>p+1)}>Next</button></nav>}
  </section>;
}
