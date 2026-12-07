import ArticleImage from '../components/ArticleImage';
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';

import apiClient from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import ConfirmModal from '../components/ConfirmModal';
import { queryKeys } from '../hooks/useApi';
import {
  usePost,
  useComments,
  useCreateComment,
  useLikeComment,
  useDiscardOptimisticComment,
  useDeleteComment,
  useDeletePost,
  useUpdateComment,
  useSavedPostStatus,
  useSavePost,
  useRemoveSavedPost,
} from '../hooks/useBlogApi';
import CommentItem from '../components/CommentItem';
import SEO from '../components/SEO';
import MarkdownContent from '../components/MarkdownContent';
import ArticleTextSize, { useArticleTextSize } from '../components/ArticleTextSize';

import {
  Calendar,
  Clock,
  Edit3,
  Trash2,
  Share2,
  Check,
  ArrowLeft,
  Send,
  MessageSquare,
  AlertCircle,
  Bookmark,
} from 'lucide-react';

const getHeadingId = (value) => value.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-');

const commentSchema = z.object({
  content: z
    .string()
    .min(1, 'Comment cannot be empty')
    .max(1000, 'Comment cannot exceed 1000 characters'),
});

const PostDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated, isAdmin } = useAuth();
  const { socket } = useSocket();
  const queryClient = useQueryClient();

  // Server state with TanStack Query
  const { data: post, isLoading: postLoading, isError: postError, refetch: retryPost } = usePost(id);
  const [commentSort, setCommentSort] = useState('newest');
  const { data: comments = [], isLoading: commentsLoading, isError: commentsError, refetch: retryComments } = useComments(post?._id, commentSort);

  // TanStack Query Mutations
  const createCommentMutation = useCreateComment(post?._id);
  const likeCommentMutation = useLikeComment(post?._id);
  const discardOptimisticComment = useDiscardOptimisticComment(post?._id);
  const deleteCommentMutation = useDeleteComment(post?._id);
  const updateCommentMutation = useUpdateComment(post?._id);
  const deletePostMutation = useDeletePost();
  const { data: isSaved = false } = useSavedPostStatus(post?._id, isAuthenticated);
  const savePostMutation = useSavePost();
  const removeSavedPostMutation = useRemoveSavedPost();
  const isSavingPost = savePostMutation.isPending || removeSavedPostMutation.isPending;
  const handleSaveToggle = () => {
    if (!post?._id || isSavingPost) return;
    (isSaved ? removeSavedPostMutation : savePostMutation).mutate(post._id);
  };

  // Edit Comment state
  const [, setEditingCommentId] = useState(null);
  const [editCommentText, setEditCommentText] = useState('');
  const [, setIsUpdatingComment] = useState(false);

  // Delete Modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'post' | 'comment', id }
  const [copiedLink, setCopiedLink] = useState(false);
  const [readingProgress] = useState(0);
  const articleBodyRef = useRef(null);
  const [engagement, setEngagement] = useState({ likes: 0, claps: 0, myReaction: null });
  const [followState, setFollowState] = useState({ following: false, followers: 0 });
  const [fontScale, setFontScale] = useArticleTextSize();
  const [relatedPosts] = useState([]);
  const headings = (post?.content || '').split('\n').filter((line) => /^#{1,3}\s+/.test(line)).map((line) => ({ level: line.match(/^#+/)[0].length, title: line.replace(/^#{1,3}\s+/, '').trim() }));


  const [isFollowingPending, setIsFollowingPending] = useState(false);
  const [isReactionPending, setIsReactionPending] = useState(false);
  const authorId = post?.author?._id || post?.author;

  // Load the server's canonical reaction and follow state instead of assuming
  // a local default, so the controls remain correct after refresh/navigation.
  useEffect(() => {
    if (!post?._id) return undefined;
    let active = true;
    const loadCommunityState = async () => {
      const requests = [
        apiClient.get('/community/posts/' + post._id + '/reactions'),
        authorId
          ? apiClient.get('/community/authors/' + authorId + '/follow-status')
          : Promise.resolve(null),
      ];
      const [reactionResult, followResult] = await Promise.allSettled(requests);
      if (!active) return;
      if (reactionResult.status === 'fulfilled') {
        const data = reactionResult.value?.data || {};
        setEngagement({
          likes: Number(data.likes) || 0,
          claps: Number(data.claps) || 0,
          myReaction: data.myReaction || null,
        });
      }
      if (followResult.status === 'fulfilled' && followResult.value) {
        const data = followResult.value.data || {};
        setFollowState({
          following: Boolean(data.following),
          followers: Number(data.followers) || 0,
        });
      }
    };
    loadCommunityState().catch(() => {});
    return () => { active = false; };
  }, [post?._id, authorId, isAuthenticated]);

  const handleReaction = async (type) => {
    if (!isAuthenticated) {
      toast.info('Please log in to react to articles.');
      navigate('/login');
      return;
    }
    if (!post?._id || isReactionPending) return;
    setIsReactionPending(true);
    try {
      const response = await apiClient.post('/community/posts/' + post._id + '/reactions', { type });
      const data = response.data || {};
      setEngagement({
        likes: Number(data.likes) || 0,
        claps: Number(data.claps) || 0,
        myReaction: data.type || null,
      });
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not update your reaction. Please try again.');
    } finally {
      setIsReactionPending(false);
    }
  };

  const handleFollowAuthor = async () => {
    if (!isAuthenticated) {
      toast.info('Please log in to follow this author.');
      navigate('/login');
      return;
    }
    if (!authorId || !post?._id || isFollowingPending || String(authorId) === String(user?._id)) return;
    setIsFollowingPending(true);
    try {
      const response = await apiClient.post('/community/authors/' + authorId + '/follow');
      const data = response.data || {};
      setFollowState({
        following: Boolean(data.following),
        followers: Number(data.followers) || 0,
      });
      toast.success(data.following ? 'You are now following this author.' : 'You unfollowed this author.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not update author follow status. Please try again.');
    } finally {
      setIsFollowingPending(false);
    }
  };

  const handleReportPost = async () => {
    if (!isAuthenticated) {
      toast.info('Please log in to report an article.');
      navigate('/login');
      return;
    }
    const reason = window.prompt('Choose a reason: spam, harassment, hate, misinformation, copyright, or other');
    if (!reason) return;
    const normalizedReason = reason.trim().toLowerCase();
    const allowedReasons = ['spam', 'harassment', 'hate', 'misinformation', 'copyright', 'other'];
    if (!allowedReasons.includes(normalizedReason)) {
      toast.error('Please enter one of the listed report reasons.');
      return;
    }
    try {
      await apiClient.post('/community/reports', {
        targetType: 'post',
        targetId: post._id,
        reason: normalizedReason,
      });
      toast.success('Your report has been submitted for review.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not submit your report. Please try again.');
    }
  };

  // React Hook Form for new comments
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(commentSchema),
    defaultValues: { content: '' },
  });

  useEffect(() => {
    if (!post?._id) return;
    apiClient.post('/analytics/posts/' + post._id + '/view', {}).catch(() => {});
  }, [post?._id]);

  useEffect(() => {
    if (!isAuthenticated || !post?._id) return undefined;

    // Scroll events can fire dozens of times per second. Debounce them and
    // enforce a minimum write interval so reading progress cannot exhaust the
    // API's shared rate limit (or create a request for every scroll tick).
    let scrollTimer = null;
    let lastSentAt = 0;
    let lastSentProgress = -1;
    let requestInFlight = false;

    const recordProgress = async (secondsRead = 0, force = false) => {
      const body = articleBodyRef.current;
      if (!body || requestInFlight || document.visibilityState !== 'visible') return;

      const top = body.getBoundingClientRect().top + window.scrollY;
      const scrollable = Math.max(0, body.offsetHeight - window.innerHeight);
      const progress = Math.round(scrollable === 0
        ? (window.scrollY + window.innerHeight >= top ? 100 : 0)
        : Math.min(100, Math.max(0, ((window.scrollY - top) / scrollable) * 100)));
      const now = Date.now();

      // Scroll-only updates are limited to one write per 5 seconds and are
      // skipped unless progress moved by at least one percentage point.
      if (!force && (now - lastSentAt < 5000 || Math.abs(progress - lastSentProgress) < 1)) return;

      requestInFlight = true;
      lastSentAt = now;
      lastSentProgress = progress;
      try {
        await apiClient.post('/reading-history/' + post._id, { progress, secondsRead });
      } catch (error) {
        // Do not retry 429s automatically; the next scheduled checkpoint can
        // safely update the monotonic progress record.
      } finally {
        requestInFlight = false;
      }
    };

    // One initial checkpoint, then periodic active-reading time checkpoints.
    recordProgress(0, true);
    const onScroll = () => {
      if (scrollTimer) window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => recordProgress(0), 1200);
    };
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') recordProgress(15, true);
    }, 15000);

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.clearInterval(interval);
      if (scrollTimer) window.clearTimeout(scrollTimer);
      window.removeEventListener('scroll', onScroll);
    };
  }, [isAuthenticated, post?._id]);

  // Real-time socket room synchronization
  useEffect(() => {
    if (!socket || !post?._id) return;

    socket.emit('join_post', post._id);

    const handleRefresh = () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.comments.list(post._id) });
      queryClient.invalidateQueries({ queryKey: ['comments', 'replies'] });
    };

    socket.on('new_comment', handleRefresh);
    socket.on('comment_like', handleRefresh);
    socket.on('comment_updated', handleRefresh);
    socket.on('comment_deleted', handleRefresh);

    return () => {
      socket.emit('leave_post', post._id);
      socket.off('new_comment', handleRefresh);
      socket.off('comment_like', handleRefresh);
      socket.off('comment_updated', handleRefresh);
      socket.off('comment_deleted', handleRefresh);
    };
  }, [socket, post?._id, queryClient]);

  const onCommentSubmit = async (values) => {
    if (!post?._id) return;
    const content = values.content.trim();
    reset();
    try {
      await createCommentMutation.mutateAsync({
        postId: post._id,
        content,
      });
    } catch (err) {
      // Failed items remain visible in cache with status: 'error' and can be retried or discarded
    }
  };

  const onReplySubmit = async ({ parentCommentId, content, tempId }) => {
    if (!post?._id) return;
    try {
      await createCommentMutation.mutateAsync({
        postId: post._id,
        parentCommentId,
        content: content.trim(),
        tempId,
      });
    } catch (err) {
      // Handled in mutation error state (status: 'error') with Retry/Discard options
    }
  };

  const handleRetryComment = async (retryPayload) => {
    if (!retryPayload) return;
    try {
      await createCommentMutation.mutateAsync(retryPayload);
    } catch (err) {
      // Will remain in status: 'error' if retry fails
    }
  };

  const handleDiscardComment = (tempId, parentCommentId) => {
    discardOptimisticComment(tempId, parentCommentId);
  };

  const handleLikeToggle = async (commentId) => {
    await likeCommentMutation.mutateAsync({ commentId, postId: post?._id });
  };

  const handleUpdateComment = async (commentId, newContent) => {
    const textToSave = newContent !== undefined ? newContent : editCommentText;
    if (!textToSave?.trim()) return;
    setIsUpdatingComment(true);
    try {
      await updateCommentMutation.mutateAsync({
        commentId,
        content: textToSave.trim(),
      });
      setEditingCommentId(null);
      setEditCommentText('');
    } catch (err) {
      throw err;
    } finally {
      setIsUpdatingComment(false);
    }
  };

  const confirmDeleteAction = async () => {
    if (!deleteTarget) return;

    if (deleteTarget.type === 'post') {
      await deletePostMutation.mutateAsync(post._id);
      navigate('/');
    } else if (deleteTarget.type === 'comment') {
      await deleteCommentMutation.mutateAsync(deleteTarget.id);
      setDeleteModalOpen(false);
      setDeleteTarget(null);
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    try {
      // navigator.clipboard requires secure context (HTTPS or localhost)
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
      } else {
        // Fallback for non-secure contexts (e.g. LAN IP access)
        const textArea = document.createElement('textarea');
        textArea.value = url;
        textArea.style.position = 'fixed';
        textArea.style.left = '-9999px';
        textArea.style.top = '-9999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
      setCopiedLink(true);
      toast.info('Article link copied to clipboard!', { autoClose: 3000 });
      setTimeout(() => setCopiedLink(false), 2000);
    } catch (err) {
      toast.error('Failed to copy link. Please copy the URL from the address bar.', { autoClose: 3500 });
    }
  };

  if (postLoading) {
    return (
      <div className="container-narrow" style={{ paddingTop: '4rem' }}>
        {/* Do not emit a transient noindex while a public article is loading. */}
        <div className="skeleton" style={{ width: '30%', height: '1.5rem', marginBottom: '1.5rem' }}></div>
        <div className="skeleton" style={{ width: '90%', height: '3rem', marginBottom: '1rem' }}></div>
        <div className="skeleton" style={{ width: '100%', height: '12rem', marginBottom: '2rem' }}></div>
      </div>
    );
  }

  if (postError) {
    return (
      <div className="container-narrow page-error-state" role="alert" style={{ paddingTop: '5rem', textAlign: 'center' }}>
        <SEO title="Article unavailable" noIndex />
        <h2>We couldn’t load this article</h2>
        <p style={{ color: 'var(--text-secondary)', margin: '1rem 0 2rem' }}>Check your connection and try again.</p>
        <button type="button" className="btn btn-primary" onClick={() => retryPost()}>Try again</button>
        <Link to="/" className="btn btn-secondary" style={{ marginLeft: '0.5rem' }}>Back to articles</Link>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="container-narrow" style={{ paddingTop: '5rem', textAlign: 'center' }}>
        <SEO title="Article not found" noIndex />
        <h2>Post Not Found</h2>
        <p style={{ color: 'var(--text-secondary)', margin: '1rem 0 2rem 0' }}>
          The requested article may have been deleted or moved.
        </p>
        <Link to="/" className="btn btn-primary">
          Back to Articles
        </Link>
      </div>
    );
  }

  const isPostAuthor = user && post.author && (user._id === post.author._id || user._id === post.author);
  const isAuthor = isPostAuthor;
  const canManagePost = isPostAuthor || isAdmin;

  return (
    <>
    <div className="article-reading-progress" style={{ width: readingProgress + "%" }} aria-hidden="true" />
    <article className="container article-reading-page" style={{ paddingTop: '2.5rem', maxWidth: '820px', '--article-text-scale': fontScale / 100 }}>
      <SEO
        title={post.seoTitle || post.title}
        description={post.seoDescription || (post.content ? post.content.replace(/[#*`_~\[\]]/g, '').slice(0, 160).trim() + '...' : 'Technical article on DevLog')}
        canonicalUrl={post.canonicalUrl}
        canonicalPath={'/posts/' + encodeURIComponent(post.slug || post._id)}
        noIndex={post.noIndex || post.isDeleted || post.status !== 'published'}
        type="article"
        image={'/social/' + encodeURIComponent(post._id)}
        article={{ title: post.title, publishedAt: post.publishedAt || post.createdAt, updatedAt: post.updatedAt, author: post.author?.username }}
      />
      {/* Back button */}
      <Link
        to="/"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
          color: 'var(--text-secondary)',
          fontSize: '0.875rem',
          marginBottom: '2rem',
          textDecoration: 'none',
        }}
      >
        <ArrowLeft size={16} />
        Back to all articles
      </Link>

      {/* Post Header */}
      <header style={{ marginBottom: '2.5rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
          {(post.tags || []).map((t, idx) => (
            <span key={idx} className="badge badge-secondary" style={{ fontSize: '0.75rem' }}>
              #{t}
            </span>
          ))}
        </div>

        <h1 className="article-reading-title">
          {post.title}
        </h1>

        {/* Metadata bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
            paddingBottom: '1.5rem',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <div
                style={{
                  width: '2.15rem',
                  height: '2.15rem',
                  borderRadius: 'var(--radius-full)',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  color: 'var(--accent-primary)',
                  overflow: 'hidden',
                }}
              >
                {post.author?.avatar ? (
                  <img
                    src={post.author.avatar}
                    alt={post.author.username || ''}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  post.author?.username?.charAt(0).toUpperCase() || 'U'
                )}
              </div>
              <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>
                {post.author?.username || 'Unknown Author'}
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                color: 'var(--text-muted)',
                fontSize: '0.825rem',
              }}
            >
              <Calendar size={14} />
              <span>{new Date(post.createdAt).toLocaleDateString()}</span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                color: 'var(--text-muted)',
                fontSize: '0.825rem',
              }}
            >
              <Clock size={14} />
              <span>{Math.max(1, Math.ceil(post.content.length / 800))} min read</span>
            </div>
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {isAuthenticated && (
              <button onClick={handleSaveToggle} className="btn btn-secondary btn-sm" disabled={isSavingPost} aria-pressed={isSaved} title={isSaved ? 'Remove from saved articles' : 'Save article'}>
                <Bookmark size={14} fill={isSaved ? 'currentColor' : 'none'} />
                {isSavingPost ? 'Saving...' : isSaved ? 'Saved' : 'Save'}
              </button>
            )}
            <button
              onClick={handleShare}
              className="btn btn-secondary btn-sm"
              title="Copy share link"
            >
              {copiedLink ? <Check size={14} style={{ color: 'var(--success)' }} /> : <Share2 size={14} />}
              {copiedLink ? 'Copied' : 'Share'}
            </button>

            {canManagePost && (
              <>
                <Link to={`/posts/${post._id}/edit`} className="btn btn-secondary btn-sm">
                  <Edit3 size={14} />
                  Edit
                </Link>
                <button
                  onClick={() => {
                    setDeleteTarget({ type: 'post', id: post._id });
                    setDeleteModalOpen(true);
                  }}
                  className="btn btn-danger btn-sm"
                  disabled={deletePostMutation.isPending}
                  title={isAdmin && !isPostAuthor ? 'Moderate / Soft-Delete Article (Admin)' : 'Delete Article'}
                >
                  <Trash2 size={14} />
                  {isAdmin && !isPostAuthor ? 'Delete (Admin)' : 'Delete'}
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      <section aria-label="Reader and community controls" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', padding: '1rem', marginBottom: '1.5rem', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleReaction('like')} disabled={isReactionPending} aria-pressed={engagement.myReaction === 'like'}>👍 Like ({engagement.likes})</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleReaction('clap')} disabled={isReactionPending} aria-pressed={engagement.myReaction === 'clap'}>👏 Clap ({engagement.claps})</button>
          {post.author?._id && user?._id !== post.author._id && <button type="button" className="btn btn-secondary btn-sm" onClick={handleFollowAuthor} disabled={isFollowingPending}>{isFollowingPending ? 'Updating…' : followState.following ? 'Following' : 'Follow author'} · {followState.followers}</button>}
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleReportPost}>Report</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.open("https://www.linkedin.com/sharing/share-offsite/?url=" + encodeURIComponent(window.location.href), "_blank", "noopener,noreferrer")}>LinkedIn</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.open("https://twitter.com/intent/tweet?url=" + encodeURIComponent(window.location.href) + "&text=" + encodeURIComponent(post.title), "_blank", "noopener,noreferrer")}>X</button>
        </div>
        <ArticleTextSize value={fontScale} onChange={setFontScale} />
      </section>


      

      {post.coverImage && <ArticleImage className="article-cover" src={post.coverImage} alt={post.title} loading="eager" />}
      {post.excerpt && <p className="article-excerpt">{post.excerpt}</p>}
      {headings.length > 1 && (
        <nav className="article-toc" aria-label="Table of contents">
          <h2>In this article</h2>
          <ul>{headings.map((heading, index) => (
            <li key={heading.title + index} style={{ marginLeft: ((heading.level - 1) * 0.8) + "rem" }}>
              <a href={"#" + getHeadingId(heading.title)}>{heading.title}</a>
            </li>
          ))}</ul>
        </nav>
      )}

      {/* Post Body */}
      <section
        ref={articleBodyRef}
        className="published-article-body"
        style={{
          fontSize: 'calc(1.125rem * var(--article-text-scale, 1))',
          lineHeight: 1.8,
          color: 'var(--text-primary)',
          marginBottom: '4rem',
          whiteSpace: 'pre-line',
          wordBreak: 'break-word',
        }}
      >
        <MarkdownContent content={post.content} />
      </section>
      {relatedPosts.length > 0 && <section aria-label="Related articles" style={{ marginBottom: '3rem' }}>
        <h2 style={{ fontSize: '1.25rem', marginBottom: '1rem' }}>Related articles</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
          {relatedPosts.map((item) => <Link key={item._id} to={'/posts/' + (item.slug || item._id)} className="card" style={{ padding: '1rem', textDecoration: 'none' }}>
            <strong>{item.title}</strong><p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: '0.5rem' }}>{item.excerpt || 'Read this related article'}</p>
          </Link>)}
        </div>
      </section>}


      {/* Author Bio Card */}
      {post.author && post.author.bio && (
        <div
          className="card"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '1.25rem',
            padding: '1.5rem',
            marginBottom: '4rem',
            background: 'var(--bg-elevated)',
          }}
        >
          <div
            style={{
              width: '3.75rem',
              height: '3.75rem',
              borderRadius: 'var(--radius-full)',
              background: 'linear-gradient(135deg, var(--accent-primary), #6366f1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: '1.35rem',
              fontWeight: 700,
              flexShrink: 0,
              overflow: 'hidden',
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.2)',
            }}
          >
            {post.author.avatar ? (
              <img
                src={post.author.avatar}
                alt={post.author.username}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              post.author.username.charAt(0).toUpperCase()
            )}
          </div>
          <div>
            <h4 style={{ fontSize: '1rem', marginBottom: '0.25rem' }}>About {post.author.username}</h4>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{post.author.bio}</p>
          </div>
        </div>
      )}

      {/* Facebook-Style Comments Section */}
      <section style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '3rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '2rem' }}>
          <MessageSquare size={22} style={{ color: 'var(--accent-primary)' }} />
          <h2 style={{ fontSize: '1.35rem' }}>Discussion ({comments.length})</h2>
          <select aria-label="Sort discussion" value={commentSort} onChange={(event) => setCommentSort(event.target.value)} className="form-input" style={{ marginLeft: 'auto', width: 'auto', minWidth: '130px' }}>
            <option value="newest">Newest</option>
            <option value="top">Top comments</option>
          </select>
        </div>

        {/* Facebook-style Top Composer */}
        {isAuthenticated ? (
          <form onSubmit={handleSubmit(onCommentSubmit)} noValidate className="fb-top-composer">
            <div className="fb-avatar" title={user?.username}>
              {user?.username?.charAt(0).toUpperCase() || 'U'}
            </div>
            <div className="fb-composer-body">
              <textarea
                className={`fb-composer-input ${errors.content ? 'auth-input-error' : ''}`}
                placeholder="Write a constructive response or question..."
                {...register('content')}
              />
              {errors.content && (
                <div style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                  <AlertCircle size={12} />
                  <span>{errors.content.message}</span>
                </div>
              )}
              <div className="fb-composer-footer">
                <button
                  type="submit"
                  disabled={isSubmitting || createCommentMutation.isPending}
                  className="btn btn-primary btn-sm"
                >
                  <Send size={14} />
                  {createCommentMutation.isPending ? 'Posting...' : 'Post Comment'}
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div
            className="card"
            style={{
              textAlign: 'center',
              padding: '1.75rem',
              marginBottom: '2.5rem',
              background: 'var(--bg-elevated)',
            }}
          >
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              Sign in to participate in technical discussions and leave comments.
            </p>
            <Link to="/login" className="btn btn-primary btn-sm">
              Log In to Comment
            </Link>
          </div>
        )}

        {/* Facebook Comments List */}
        <div className="fb-comments-section">
          {commentsLoading ? (
            <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '1rem 0' }}>
              Loading discussion...
            </p>
          ) : commentsError ? (
            <div className="page-error-state" role="alert" style={{ textAlign: 'center', padding: '1.5rem' }}>
              <p style={{ color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>Could not load the discussion.</p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => retryComments()}>Retry discussion</button>
            </div>
          ) : comments.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem 0' }}>
              No comments yet. Be the first to start the discussion!
            </p>
          ) : (
            comments.map((comment) => (
              <CommentItem
                key={comment._id}
                comment={comment}
                postId={post._id}
                currentUser={user}
                isAdmin={isAdmin}
                onDelete={(id, isCommentAuthor) => {
                  setDeleteTarget({ type: 'comment', id, isAuthor: isCommentAuthor });
                  setDeleteModalOpen(true);
                }}
                onUpdate={handleUpdateComment}
                onReplySubmit={onReplySubmit}
                onLikeToggle={handleLikeToggle}
                onRetry={handleRetryComment}
                onDiscard={handleDiscardComment}
              />
            ))
          )}
        </div>
      </section>

      {/* Confirm Delete Modal */}
      <ConfirmModal
        isOpen={deleteModalOpen}
        onCancel={() => {
          setDeleteModalOpen(false);
          setDeleteTarget(null);
        }}
        onConfirm={confirmDeleteAction}
        title={
          deleteTarget?.type === 'post'
            ? isAdmin && !isAuthor
              ? 'Moderate & Soft-Delete Article (Admin)'
              : 'Delete Blog Article'
            : isAdmin && deleteTarget?.isAuthor === false
            ? 'Moderate Comment (Admin)'
            : 'Delete Comment'
        }
        message={
          deleteTarget?.type === 'post'
            ? isAdmin
              ? !isAuthor
                ? 'Are you sure you want to delete this article as an administrator? It will be soft-deleted and you can restore it at any time from the Admin Panel.'
                : 'Are you sure you want to delete your article? As an administrator, it will be soft-deleted and you can restore it at any time from the Admin Panel.'
              : 'Are you sure you want to delete this article? It will be soft-deleted and can be recovered by an administrator.'
            : isAdmin && deleteTarget?.isAuthor === false
            ? 'Are you sure you want to remove this comment as an administrator?'
            : 'Are you sure you want to delete this comment?'
        }
        confirmText={
          isAdmin && (deleteTarget?.type === 'post' ? !isAuthor : deleteTarget?.isAuthor === false)
            ? 'Delete as Admin'
            : 'Confirm Delete'
        }
        isDanger
        isLoading={deletePostMutation.isPending || deleteCommentMutation.isPending}
      />
    </article>
    </>
  );
};

export default PostDetails;
