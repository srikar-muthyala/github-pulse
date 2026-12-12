import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  ExternalLink,
  GitFork,
  Maximize2,
  Scale,
  Star,
} from 'lucide-react';
import {
  formatCompactNumber,
  formatRelativeDate,
  getLanguageColor,
  getReleaseBadgeLabel,
  getStarsPerDay,
} from '../utils/github';

export function RepoCard({
  repo,
  rank,
  isSaved = false,
  onToggleSave,
  onTopicClick,
  onLanguageClick,
  onExpand,
}) {
  const [copied, setCopied] = useState(false);
  const [hovering, setHovering] = useState(false);
  const cardRef = useRef(null);
  const timerRef = useRef(null);
  const hoverTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    };
  }, []);

  const cancelHover = () => {
    setHovering(false);
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  const triggerExpand = () => {
    if (!onExpand) return;
    const rect = cardRef.current?.getBoundingClientRect();
    const originRect = rect
      ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
      : null;
    onExpand(repo, originRect);
  };

  const handleMouseEnter = () => {
    if (!onExpand) return;
    // Only auto-expand on pointer devices (hover-capable screens)
    if (window.matchMedia('(hover: none)').matches) return;
    cancelHover();
    setHovering(true);
    hoverTimerRef.current = setTimeout(() => {
      setHovering(false);
      triggerExpand();
    }, 1000);
  };

  const handleCopyClone = async (e) => {
    e.stopPropagation();
    cancelHover();
    const command = `git clone ${repo.htmlUrl}.git`;
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable (e.g. non-secure context)
    }
  };

  const rankClass =
    rank === 1 ? 'rank-gold' : rank === 2 ? 'rank-silver' : rank === 3 ? 'rank-bronze' : '';
  const starsPerDay = Math.round(getStarsPerDay(repo));
  const releaseLabel = getReleaseBadgeLabel(repo);

  return (
    <article
      ref={cardRef}
      className={`repo-card ${rank === 1 ? 'repo-card-top' : ''} ${hovering ? 'repo-card-hovering' : ''}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={cancelHover}
    >
      {hovering && <span className="hover-expand-bar" aria-hidden="true" />}
      <div className="repo-card-header">
        <div className="repo-identity">
          <span className={`rank-badge ${rankClass}`}>#{rank}</span>
          {repo.isNew ? (
            <span className="delta-badge delta-new" title="New in today's snapshot">
              NEW
            </span>
          ) : repo.rankDelta > 0 ? (
            <span
              className="delta-badge delta-up"
              title={`Up ${repo.rankDelta} spots since previous snapshot`}
            >
              ▲ +{repo.rankDelta}
            </span>
          ) : repo.rankDelta < 0 ? (
            <span
              className="delta-badge delta-down"
              title={`Down ${Math.abs(repo.rankDelta)} spots since previous snapshot`}
            >
              ▼ {repo.rankDelta}
            </span>
          ) : null}
          {repo.owner.avatarUrl ? (
            <img
              className="owner-avatar"
              src={repo.owner.avatarUrl}
              alt={`${repo.owner.login} avatar`}
              loading="lazy"
            />
          ) : null}
          <a
            className="repo-title"
            href={repo.htmlUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={cancelHover}
          >
            <span className="repo-owner">{repo.owner.login}/</span>
            <span className="repo-name">{repo.name}</span>
          </a>
        </div>

        <a
          className="repo-star-pill"
          href={`${repo.htmlUrl}/stargazers`}
          target="_blank"
          rel="noopener noreferrer"
          title={`${repo.stars.toLocaleString()} stars`}
          onClick={cancelHover}
        >
          <Star size={14} className="star-icon" />
          <span>{formatCompactNumber(repo.stars)}</span>
        </a>
      </div>

      <p className="repo-description">
        {repo.description || 'No description provided.'}
      </p>

      {repo.topics.length > 0 && (
        <div className="repo-topics">
          {repo.topics.slice(0, 4).map((topic) => (
            <button
              key={topic}
              type="button"
              className="topic-chip"
              onClick={() => {
                cancelHover();
                onTopicClick(topic);
              }}
              title={`Filter by topic: ${topic}`}
            >
              {topic}
            </button>
          ))}
        </div>
      )}

      <div className="repo-footer">
        <div className="repo-meta">
          {repo.language && repo.language !== 'Unknown' && (
            <button
              type="button"
              className="meta-button"
              onClick={() => {
                cancelHover();
                onLanguageClick(repo.language);
              }}
              title={`Filter by ${repo.language}`}
            >
              <span
                className="lang-dot"
                style={{ backgroundColor: getLanguageColor(repo.language) }}
              />
              <span>{repo.language}</span>
            </button>
          )}

          <span className="meta-item" title={`${repo.forks.toLocaleString()} forks`}>
            <GitFork size={13} />
            <span>{formatCompactNumber(repo.forks)}</span>
          </span>

          {repo.license && (
            <span className="meta-item">
              <Scale size={13} />
              <span>{repo.license}</span>
            </span>
          )}

          <span className="meta-item meta-muted" title={`Created ${repo.createdAt}`}>
            {formatRelativeDate(repo.createdAt)}
          </span>

          {starsPerDay >= 1 && (
            <span
              className="velocity-badge"
              title={`Average star velocity: ~${starsPerDay.toLocaleString()} stars/day`}
            >
              🔥 +{formatCompactNumber(starsPerDay)} ★/day
            </span>
          )}
        </div>

        <div className="repo-actions">
          {releaseLabel && (
            <a
              className="repo-release-btn"
              href={`${repo.htmlUrl}/releases/latest`}
              target="_blank"
              rel="noopener noreferrer"
              title={`Open latest release (${releaseLabel})`}
              onClick={cancelHover}
            >
              <Download size={13} />
              <span>{releaseLabel === 'APK / Releases' ? 'APK' : 'EXE'}</span>
            </a>
          )}

          <button
            type="button"
            className={`repo-action-btn save-btn ${isSaved ? 'saved' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              cancelHover();
              onToggleSave?.(repo);
            }}
            aria-pressed={isSaved}
            title={isSaved ? 'Remove from saved shortlist' : 'Save to shortlist'}
            aria-label={isSaved ? `Remove ${repo.fullName} from saved` : `Save ${repo.fullName}`}
          >
            <Bookmark size={14} className={isSaved ? 'bookmark-filled' : ''} />
          </button>

          <button
            type="button"
            className="repo-action-btn"
            onClick={() => {
              cancelHover();
              triggerExpand();
            }}
            title="Expand repo details & README"
            aria-label={`Expand details for ${repo.fullName}`}
          >
            <Maximize2 size={14} />
          </button>

          <button
            type="button"
            className={`repo-action-btn clone-btn ${copied ? 'copied' : ''}`}
            onClick={handleCopyClone}
            title={`Copy: git clone ${repo.htmlUrl}.git`}
            aria-label={`Copy git clone command for ${repo.fullName}`}
          >
            <span className="clone-icon-wrap" key={copied ? 'check' : 'copy'}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </span>
            <span className="clone-label">{copied ? 'Copied!' : ''}</span>
          </button>

          <a
            className="repo-action-btn"
            href={repo.htmlUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${repo.fullName} on GitHub`}
            title="Open on GitHub"
            onClick={cancelHover}
          >
            <ExternalLink size={14} />
          </a>
        </div>
      </div>
    </article>
  );
}
