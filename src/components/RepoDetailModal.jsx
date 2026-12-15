import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  ExternalLink,
  GitFork,
  Globe,
  Languages,
  Play,
  Scale,
  Star,
  Terminal,
  X,
} from 'lucide-react';
import {
  fetchRepoDetails,
  formatCompactNumber,
  formatRelativeDate,
  getLanguageColor,
  getReleaseBadgeLabel,
  getStarsPerDay,
} from '../utils/github';
import { hasNonEnglishScript, translateRepoContent } from '../utils/translate';

function getInvertedTransform(cardEl, originRect) {
  if (!cardEl || !originRect) {
    return 'translate3d(0, 16px, 0) scale(0.92)';
  }
  const target = cardEl.getBoundingClientRect();
  if (!target.width || !target.height) {
    return 'translate3d(0, 16px, 0) scale(0.92)';
  }
  const dx =
    originRect.left + originRect.width / 2 - (target.left + target.width / 2);
  const dy =
    originRect.top + originRect.height / 2 - (target.top + target.height / 2);
  const sx = Math.max(0.28, Math.min(1, originRect.width / target.width));
  const sy = Math.max(0.18, Math.min(1, originRect.height / target.height));
  return `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
}

export function RepoDetailModal({
  repo,
  originRect,
  isSaved = false,
  onToggleSave,
  onClose,
  onTopicClick,
  onLanguageClick,
}) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeVideoIndex, setActiveVideoIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState('');
  const [translated, setTranslated] = useState(null);
  const [showTranslated, setShowTranslated] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState('');

  const backdropRef = useRef(null);
  const cardRef = useRef(null);
  const originRectRef = useRef(originRect);
  const closingRef = useRef(false);
  const closeTimerRef = useRef(null);
  const copyTimerRef = useRef(null);
  const cmdTimerRef = useRef(null);
  const translateAbortRef = useRef(null);

  useLayoutEffect(() => {
    const card = cardRef.current;
    const backdrop = backdropRef.current;
    if (!card || !backdrop) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const startTransform = getInvertedTransform(card, originRectRef.current);
    backdrop.style.transition = 'none';
    backdrop.style.opacity = '0';
    card.style.transition = 'none';
    card.style.transform = startTransform;
    card.style.opacity = '0.75';

    // Force layout before playing forward animation
    void card.offsetWidth;

    const rafId = window.requestAnimationFrame(() => {
      backdrop.style.transition = 'opacity 0.28s ease';
      backdrop.style.opacity = '1';
      card.style.transition =
        'transform 0.42s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.26s ease';
      card.style.transform = 'translate3d(0, 0, 0) scale(1, 1)';
      card.style.opacity = '1';
    });

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  const handleRequestClose = useCallback(
    (afterClose) => {
      if (closingRef.current) return;
      closingRef.current = true;

      const finish = () => {
        if (afterClose) afterClose();
        onClose();
      };

      const card = cardRef.current;
      const backdrop = backdropRef.current;
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (!card || !backdrop || reducedMotion) {
        finish();
        return;
      }

      const endTransform = getInvertedTransform(card, originRectRef.current);
      backdrop.style.transition = 'opacity 0.26s ease';
      backdrop.style.opacity = '0';
      card.style.transition =
        'transform 0.32s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.24s ease';
      card.style.transform = endTransform;
      card.style.opacity = '0';

      closeTimerRef.current = setTimeout(finish, 320);
    },
    [onClose],
  );

  useEffect(() => {
    const controller = new AbortController();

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
      if (e.key === 'Escape') handleRequestClose();
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (cmdTimerRef.current) clearTimeout(cmdTimerRef.current);
      if (translateAbortRef.current) translateAbortRef.current.abort();
    };
  }, [handleRequestClose]);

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

  const handleCopyInstall = async (command) => {
    try {
      await navigator.clipboard.writeText(command);
      setCopiedCmd(command);
      if (cmdTimerRef.current) clearTimeout(cmdTimerRef.current);
      cmdTimerRef.current = setTimeout(() => setCopiedCmd(''), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleToggleTranslate = async () => {
    if (translating) return;
    if (showTranslated) {
      setShowTranslated(false);
      return;
    }
    if (translated) {
      setShowTranslated(true);
      return;
    }

    if (translateAbortRef.current) {
      translateAbortRef.current.abort();
    }
    const controller = new AbortController();
    translateAbortRef.current = controller;

    try {
      setTranslating(true);
      setTranslateError('');
      const result = await translateRepoContent({
        fullName: repo.fullName,
        description: repo.description,
        readmeHtml: details?.readmeHtml ?? '',
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setTranslated(result);
        setShowTranslated(true);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setTranslateError(err?.message || 'Could not translate README right now.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setTranslating(false);
      }
    }
  };

  const videos = details?.videos ?? [];
  const installCommands = details?.installCommands ?? [];
  const activeVideo = videos[activeVideoIndex] ?? null;
  const starsPerDay = Math.round(getStarsPerDay(repo));
  const releaseLabel = getReleaseBadgeLabel(repo);
  const isLikelyNonEnglish = hasNonEnglishScript(
    `${repo.description || ''} ${(details?.readmeHtml || '').slice(0, 1200)}`,
  );
  const displayedDescription =
    showTranslated && translated?.description
      ? translated.description
      : repo.description || 'No description provided.';
  const displayedReadmeHtml =
    showTranslated && translated?.readmeHtml
      ? translated.readmeHtml
      : details?.readmeHtml || '';

  return (
    <div
      ref={backdropRef}
      className="expanded-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${repo.fullName} repository details`}
      onClick={() => handleRequestClose()}
    >
      <div
        ref={cardRef}
        className="expanded-card"
        onClick={(e) => e.stopPropagation()}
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
                    onClick={() =>
                      handleRequestClose(() => onLanguageClick(repo.language))
                    }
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
                {starsPerDay >= 1 && (
                  <span className="velocity-badge">
                    🔥 +{formatCompactNumber(starsPerDay)} ★/day
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="expanded-header-actions">
            <button
              type="button"
              className={`spotlight-secondary-btn translate-btn ${showTranslated ? 'active' : ''} ${isLikelyNonEnglish && !showTranslated ? 'suggested' : ''}`}
              onClick={handleToggleTranslate}
              disabled={loading || translating}
              title={
                showTranslated
                  ? 'Switch back to original language'
                  : 'Translate description and README to English'
              }
            >
              <Languages size={14} className={translating ? 'spin-icon' : ''} />
              <span>
                {translating
                  ? 'Translating...'
                  : showTranslated
                    ? 'Original'
                    : 'Translate'}
              </span>
            </button>

            <button
              type="button"
              className={`spotlight-secondary-btn save-pill-btn ${isSaved ? 'saved' : ''}`}
              onClick={() => onToggleSave?.(repo)}
              aria-pressed={isSaved}
              title={isSaved ? 'Remove from saved shortlist' : 'Save to shortlist'}
            >
              <Bookmark size={14} className={isSaved ? 'bookmark-filled' : ''} />
              <span>{isSaved ? 'Saved' : 'Save'}</span>
            </button>

            <a
              className="spotlight-secondary-btn"
              href={`${repo.htmlUrl}/releases/latest`}
              target="_blank"
              rel="noopener noreferrer"
              title="Open latest GitHub Release downloads"
            >
              <Download size={14} />
              <span>{releaseLabel || 'Releases'}</span>
            </a>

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
              onClick={() => handleRequestClose()}
              aria-label="Close expanded view"
              title="Close (Esc)"
            >
              <X size={17} />
            </button>
          </div>
        </header>

        <div className="expanded-scroll-body">
          <div className="expanded-summary-block">
            <p className="expanded-description">{displayedDescription}</p>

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
                      onClick={() => handleRequestClose(() => onTopicClick(topic))}
                    >
                      #{topic}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {installCommands.length > 0 && (
            <section className="expanded-install-section" aria-label="Quick install commands">
              <div className="install-header">
                <Terminal size={13} />
                <span>Quick Install</span>
              </div>
              <div className="install-commands-list">
                {installCommands.map(({ manager, command }) => {
                  const isCopied = copiedCmd === command;
                  return (
                    <button
                      key={command}
                      type="button"
                      className={`install-cmd-chip ${isCopied ? 'copied' : ''}`}
                      onClick={() => handleCopyInstall(command)}
                      title={`Copy: ${command}`}
                    >
                      <span className="install-manager">{manager}</span>
                      <code className="install-code">{command}</code>
                      <span className="install-copy-icon">
                        {isCopied ? <Check size={13} /> : <Copy size={13} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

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
            <div className="readme-section-header">
              <span>
                {showTranslated
                  ? `README Preview (Translated${translated?.detectedLang ? ` from ${translated.detectedLang.toUpperCase()}` : ' to English'})`
                  : 'README Preview'}
              </span>
              <button
                type="button"
                className={`readme-translate-inline ${showTranslated ? 'active' : ''}`}
                onClick={handleToggleTranslate}
                disabled={loading || translating}
              >
                <Languages size={12} />
                <span>
                  {translating
                    ? 'Translating...'
                    : showTranslated
                      ? 'Show Original'
                      : 'Translate to English'}
                </span>
              </button>
            </div>
            {translateError && (
              <div className="translate-error-bar">
                <span>{translateError}</span>
                <a
                  href={`https://translate.google.com/translate?sl=auto&tl=en&u=${encodeURIComponent(repo.htmlUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open in Google Translate ↗
                </a>
              </div>
            )}
            {loading ? (
              <div className="readme-skeleton">
                <div className="skeleton-line w-60" />
                <div className="skeleton-line w-90" />
                <div className="skeleton-line w-75" />
                <div className="skeleton-line w-85" />
              </div>
            ) : error ? (
              <div className="readme-fallback">{error}</div>
            ) : details?.missingReadme || !displayedReadmeHtml ? (
              <div className="readme-fallback">
                No README found for this repository.
              </div>
            ) : (
              <div
                className="readme-body"
                // Sanitized in parseAndSanitizeReadme() in src/utils/github.js
                dangerouslySetInnerHTML={{ __html: displayedReadmeHtml }}
              />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
