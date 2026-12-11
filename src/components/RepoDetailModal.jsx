import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  GitFork,
  Globe,
  Play,
  Scale,
  Star,
  X,
} from 'lucide-react';
import {
  fetchRepoDetails,
  formatCompactNumber,
  formatRelativeDate,
  getLanguageColor,
} from '../utils/github';

export function RepoDetailModal({
  repo,
  onClose,
  onTopicClick,
  onLanguageClick,
}) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeVideoIndex, setActiveVideoIndex] = useState(0);
  const [copied, setCopied] = useState(false);

  const enteredCardRef = useRef(false);
  const leaveTimerRef = useRef(null);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    enteredCardRef.current = false;

    async function load() {
      try {
        setLoading(true);
        setError('');
        setActiveVideoIndex(0);
        const result = await fetchRepoDetails(repo.fullName, controller.signal);
        if (!controller.signal.aborted) {
          setDetails(result);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message || 'Could not load README preview.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      controller.abort();
    };
  }, [repo.fullName]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, [onClose]);

  const handleCopyClone = async () => {
    try {
      await navigator.clipboard.writeText(`git clone ${repo.htmlUrl}.git`);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCardMouseEnter = () => {
    enteredCardRef.current = true;
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  };

  const handleCardMouseLeave = () => {
    if (!enteredCardRef.current) return;
    leaveTimerRef.current = setTimeout(() => {
      onClose();
    }, 260);
  };

  const videos = details?.videos ?? [];
  const activeVideo = videos[activeVideoIndex] ?? null;

  return (
    <div
      className="expanded-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${repo.fullName} repository details`}
      onClick={onClose}
    >
      <div
        className="expanded-card"
        onClick={(e) => e.stopPropagation()}
        onMouseEnter={handleCardMouseEnter}
        onMouseLeave={handleCardMouseLeave}
      >
        <header className="expanded-header">
          <div className="expanded-title-group">
            {repo.owner.avatarUrl ? (
              <img
                className="expanded-avatar"
                src={repo.owner.avatarUrl}
                alt={`${repo.owner.login} avatar`}
              />
            ) : null}
            <div className="expanded-title-meta">
              <a
                className="expanded-repo-title"
                href={repo.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className="repo-owner">{repo.owner.login}/</span>
                <span>{repo.name}</span>
              </a>
              <div className="expanded-stats-row">
                <span className="meta-item">
                  <Star size={13} className="star-icon" />
                  {repo.stars.toLocaleString()} stars
                </span>
                <span className="meta-item">
                  <GitFork size={13} />
                  {formatCompactNumber(repo.forks)} forks
                </span>
                {repo.language && repo.language !== 'Unknown' && (
                  <button
                    type="button"
                    className="meta-button"
                    onClick={() => {
                      onLanguageClick(repo.language);
                      onClose();
                    }}
                  >
                    <span
                      className="lang-dot"
                      style={{ backgroundColor: getLanguageColor(repo.language) }}
                    />
                    <span>{repo.language}</span>
                  </button>
                )}
                {repo.license && (
                  <span className="meta-item">
                    <Scale size={13} />
                    {repo.license}
                  </span>
                )}
                <span className="meta-item meta-muted">
                  Created {formatRelativeDate(repo.createdAt)}
                </span>
              </div>
            </div>
          </div>

          <div className="expanded-header-actions">
            <button
              type="button"
              className={`spotlight-secondary-btn ${copied ? 'copied' : ''}`}
              onClick={handleCopyClone}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? 'Copied!' : 'Clone'}</span>
            </button>

            <a
              className="spotlight-primary-btn expanded-gh-btn"
              href={repo.htmlUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>GitHub</span>
              <ExternalLink size={14} />
            </a>

            <button
              type="button"
              className="icon-button"
              onClick={onClose}
              aria-label="Close expanded view"
              title="Close (Esc)"
            >
              <X size={17} />
            </button>
          </div>
        </header>

        <div className="expanded-scroll-body">
          <div className="expanded-summary-block">
            <p className="expanded-description">
              {repo.description || 'No description provided.'}
            </p>

            <div className="expanded-sub-links">
              {repo.homepage && /^https?:\/\//i.test(repo.homepage) && (
                <a
                  className="expanded-homepage-link"
                  href={repo.homepage}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Globe size={13} />
                  <span>{repo.homepage}</span>
                </a>
              )}

              {repo.topics.length > 0 && (
                <div className="repo-topics">
                  {repo.topics.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      className="topic-chip"
                      onClick={() => {
                        onTopicClick(topic);
                        onClose();
                      }}
                    >
                      #{topic}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {activeVideo && (
            <section className="expanded-video-section" aria-label="Repository demo video">
              <div className="expanded-video-bar">
                <span className="video-badge">
                  <Play size={12} />
                  Demo Video (Auto-playing)
                </span>
                {videos.length > 1 && (
                  <div className="video-switcher">
                    {videos.map((v, idx) => (
                      <button
                        key={v.src}
                        type="button"
                        className={`video-tab ${idx === activeVideoIndex ? 'active' : ''}`}
                        onClick={() => setActiveVideoIndex(idx)}
                      >
                        Clip {idx + 1}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {activeVideo.type === 'youtube' ? (
                <div className="video-frame-wrap">
                  <iframe
                    src={activeVideo.src}
                    title={`${repo.fullName} demo video`}
                    allow="autoplay; encrypted-media; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : (
                <video
                  key={activeVideo.src}
                  className="expanded-video-player"
                  src={activeVideo.src}
                  autoPlay
                  muted
                  loop
                  controls
                  playsInline
                  preload="auto"
                />
              )}
            </section>
          )}

          <section className="expanded-readme-section">
            <div className="readme-section-header">README Preview</div>
            {loading ? (
              <div className="readme-skeleton">
                <div className="skeleton-line w-60" />
                <div className="skeleton-line w-90" />
                <div className="skeleton-line w-75" />
                <div className="skeleton-line w-85" />
              </div>
            ) : error ? (
              <div className="readme-fallback">{error}</div>
            ) : details?.missingReadme || !details?.readmeHtml ? (
              <div className="readme-fallback">
                No README found for this repository.
              </div>
            ) : (
              <div
                className="readme-body"
                // Sanitized in parseAndSanitizeReadme() in src/utils/github.js
                dangerouslySetInnerHTML={{ __html: details.readmeHtml }}
              />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
