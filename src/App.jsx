import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  Bot,
  Calendar,
  Check,
  Compass,
  Copy,
  FileJson,
  FileText,
  Flame,
  GitFork,
  Globe,
  HeartHandshake,
  Laptop,
  Layers,
  Maximize2,
  Monitor,
  Moon,
  Search,
  Server,
  Share2,
  Smartphone,
  Sparkles,
  Star,
  Sun,
  Terminal,
  TerminalSquare,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { Pagination } from './components/Pagination';
import { RepoCard } from './components/RepoCard';
import { RepoDetailModal } from './components/RepoDetailModal';
import { StarfieldBackground } from './components/StarfieldBackground';
import {
  LENSES,
  PLATFORMS,
  TIMEFRAMES,
  exportSavedAsJson,
  exportSavedAsMarkdown,
  formatCompactNumber,
  getLanguageColor,
  getStarsPerDay,
  loadSavedRepos,
  matchesLens,
  matchesPlatform,
  persistSavedRepos,
  searchGitHubLive,
} from './utils/github';

const TAB_ICONS = {
  daily: Flame,
  weekly: Calendar,
  monthly: Sparkles,
  allTime: Trophy,
};

const PLATFORM_ICONS = {
  All: Layers,
  Windows: Monitor,
  Android: Smartphone,
  macOS: Laptop,
  Linux: Terminal,
};

const LENS_ICONS = {
  All: Compass,
  AI: Bot,
  SelfHosted: Server,
  CLI: TerminalSquare,
  GoodFirstIssues: HeartHandshake,
};

const POPULAR_LANGUAGES = [
  'TypeScript',
  'Python',
  'JavaScript',
  'Rust',
  'Go',
  'C++',
  'Java',
  'Shell',
];

function getInitialParam(key, fallback) {
  const params = new URLSearchParams(window.location.search);
  return params.get(key) || fallback;
}

export default function App() {
  const [snapshot, setSnapshot] = useState(null);
  const [loadingSnapshot, setLoadingSnapshot] = useState(true);
  const [snapshotError, setSnapshotError] = useState('');

  const [timeframe, setTimeframe] = useState(() => {
    const initial = getInitialParam('tab', 'daily');
    return initial === 'saved' || TIMEFRAMES.some((t) => t.id === initial) ? initial : 'daily';
  });
  const [platform, setPlatform] = useState(() => {
    const initial = getInitialParam('platform', 'All');
    return PLATFORMS.some((p) => p.id === initial) ? initial : 'All';
  });
  const [lens, setLens] = useState(() => {
    const initial = getInitialParam('lens', 'All');
    return LENSES.some((l) => l.id === initial) ? initial : 'All';
  });
  const [language, setLanguage] = useState(() => getInitialParam('lang', 'All'));
  const [query, setQuery] = useState(() => getInitialParam('q', ''));
  const [sortBy, setSortBy] = useState('stars');
  const [page, setPage] = useState(() => {
    const parsed = Number.parseInt(getInitialParam('page', '1'), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  });
  const [pageSize, setPageSize] = useState(12);
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('gh-pulse-theme') || 'dark';
  });

  const [liveResults, setLiveResults] = useState(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [shareCopied, setShareCopied] = useState(false);
  const [spotlightCopied, setSpotlightCopied] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [expandedState, setExpandedState] = useState(null);
  const [savedRepos, setSavedRepos] = useState(() => loadSavedRepos());

  const searchInputRef = useRef(null);
  const spotlightRef = useRef(null);
  const resultsHeaderRef = useRef(null);
  const shareTimerRef = useRef(null);
  const spotlightTimerRef = useRef(null);
  const liveReqIdRef = useRef(0);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('gh-pulse-theme', theme);
  }, [theme]);

  useEffect(() => {
    return () => {
      if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
      if (spotlightTimerRef.current) clearTimeout(spotlightTimerRef.current);
    };
  }, []);

  // Keep URL query params synced for clean shareable filter links.
  useEffect(() => {
    const params = new URLSearchParams();
    if (timeframe !== 'daily') params.set('tab', timeframe);
    if (platform !== 'All') params.set('platform', platform);
    if (lens !== 'All') params.set('lens', lens);
    if (language !== 'All') params.set('lang', language);
    if (query.trim()) params.set('q', query.trim());
    if (page > 1) params.set('page', String(page));
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [timeframe, platform, lens, language, query, page]);

  // Keyboard shortcut "/" focuses search; Escape clears if focused.
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === '/' && document.activeElement !== searchInputRef.current) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && document.activeElement === searchInputRef.current) {
        setQuery('');
        setPage(1);
        searchInputRef.current?.blur();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Track scroll position for Back-to-Top button.
  useEffect(() => {
    function handleScroll() {
      setShowScrollTop(window.scrollY > 420);
    }
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Load daily static snapshot.
  useEffect(() => {
    let active = true;
    async function loadSnapshot() {
      try {
        setLoadingSnapshot(true);
        const res = await fetch('./data/repos.json');
        if (!res.ok) throw new Error(`Snapshot missing (${res.status})`);
        const data = await res.json();
        if (active) {
          setSnapshot(data);
          setSnapshotError('');
        }
      } catch (err) {
        if (active) {
          setSnapshotError(err.message || 'Could not load repository snapshot.');
        }
      } finally {
        if (active) setLoadingSnapshot(false);
      }
    }
    loadSnapshot();
    return () => {
      active = false;
    };
  }, []);

  const maybeEnrichResults = async (
    nextTimeframe,
    nextPlatform,
    nextLens,
    nextLanguage,
    nextQuery,
  ) => {
    const reqId = ++liveReqIdRef.current;
    if (nextTimeframe === 'saved' || (nextPlatform === 'All' && nextLens === 'All')) {
      setLiveLoading(false);
      return;
    }

    const preCachedPlatformList =
      nextPlatform !== 'All' ? snapshot?.platforms?.[nextPlatform]?.[nextTimeframe] : null;
    const preCachedGfiList =
      nextLens === 'GoodFirstIssues' && nextPlatform === 'All'
        ? snapshot?.lenses?.goodFirstIssues
        : null;

    if (
      (Array.isArray(preCachedPlatformList) &&
        preCachedPlatformList.length > 0 &&
        nextLens === 'All' &&
        !nextQuery.trim() &&
        nextLanguage === 'All') ||
      (Array.isArray(preCachedGfiList) &&
        preCachedGfiList.length > 0 &&
        !nextQuery.trim() &&
        nextLanguage === 'All')
    ) {
      setLiveLoading(false);
      return;
    }

    const list =
      preCachedPlatformList ??
      preCachedGfiList ??
      snapshot?.repos?.[nextTimeframe] ??
      [];
    const needle = nextQuery.trim().toLowerCase();
    const cachedMatches = list.filter((repo) => {
      if (!preCachedPlatformList && nextPlatform !== 'All' && !matchesPlatform(repo, nextPlatform)) {
        return false;
      }
      if (!preCachedGfiList && nextLens !== 'All' && !matchesLens(repo, nextLens)) {
        return false;
      }
      if (nextLanguage !== 'All' && repo.language !== nextLanguage) return false;
      if (!needle) return true;
      return (
        repo.fullName.toLowerCase().includes(needle) ||
        repo.description.toLowerCase().includes(needle) ||
        repo.language.toLowerCase().includes(needle) ||
        repo.topics.some((t) => t.toLowerCase().includes(needle))
      );
    });

    if (cachedMatches.length >= 8) return;

    try {
      setLiveLoading(true);
      const items = await searchGitHubLive({
        timeframe: nextTimeframe,
        language: nextLanguage,
        platform: nextPlatform,
        lens: nextLens,
        query: nextQuery,
      });
      if (liveReqIdRef.current === reqId) {
        setLiveResults(items);
      }
    } catch {
      // Keep cached matches if GitHub live search is rate-limited
    } finally {
      if (liveReqIdRef.current === reqId) {
        setLiveLoading(false);
      }
    }
  };

  const handleToggleSave = (repo) => {
    setSavedRepos((prev) => {
      const exists = prev.some((item) => item.id === repo.id);
      const next = exists
        ? prev.filter((item) => item.id !== repo.id)
        : [{ ...repo, savedAt: new Date().toISOString() }, ...prev];
      persistSavedRepos(next);
      return next;
    });
  };

  const handleClearSaved = () => {
    setSavedRepos([]);
    persistSavedRepos([]);
    setPage(1);
  };

  const handleTimeframeChange = (nextTimeframe) => {
    setTimeframe(nextTimeframe);
    setPage(1);
    setLiveResults(null);
    setLiveError('');
    maybeEnrichResults(nextTimeframe, platform, lens, language, query);
  };

  const handlePlatformChange = (nextPlatform) => {
    setPlatform(nextPlatform);
    setPage(1);
    setLiveResults(null);
    setLiveError('');
    maybeEnrichResults(timeframe, nextPlatform, lens, language, query);
  };

  const handleLensChange = (nextLens) => {
    setLens(nextLens);
    setPage(1);
    setLiveResults(null);
    setLiveError('');
    maybeEnrichResults(timeframe, platform, nextLens, language, query);
  };

  const handleLanguageChange = (nextLanguage) => {
    setLanguage(nextLanguage);
    setPage(1);
    setLiveResults(null);
    setLiveError('');
    maybeEnrichResults(timeframe, platform, lens, nextLanguage, query);
  };

  const handleTopicClick = (topic) => {
    setQuery(topic);
    setPage(1);
    setLiveResults(null);
    setLiveError('');
  };

  const handlePageChange = (nextPage) => {
    setPage(nextPage);
    resultsHeaderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handlePageSizeChange = (nextSize) => {
    setPageSize(nextSize);
    setPage(1);
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareCopied(true);
      if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
      shareTimerRef.current = setTimeout(() => setShareCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCopySpotlightClone = async (htmlUrl) => {
    try {
      await navigator.clipboard.writeText(`git clone ${htmlUrl}.git`);
      setSpotlightCopied(true);
      if (spotlightTimerRef.current) clearTimeout(spotlightTimerRef.current);
      spotlightTimerRef.current = setTimeout(() => setSpotlightCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const isSavedView = timeframe === 'saved';

  const savedIdSet = useMemo(() => {
    return new Set(savedRepos.map((repo) => repo.id));
  }, [savedRepos]);

  const activePreCachedPlatformList = useMemo(() => {
    if (isSavedView || platform === 'All') return null;
    const list = snapshot?.platforms?.[platform]?.[timeframe];
    return Array.isArray(list) && list.length > 0 ? list : null;
  }, [snapshot, timeframe, platform, isSavedView]);

  const activePreCachedLensList = useMemo(() => {
    if (isSavedView || platform !== 'All' || lens !== 'GoodFirstIssues') return null;
    const list = snapshot?.lenses?.goodFirstIssues;
    return Array.isArray(list) && list.length > 0 ? list : null;
  }, [snapshot, platform, lens, isSavedView]);

  const baseRepos = useMemo(() => {
    if (isSavedView) return savedRepos;
    if (activePreCachedPlatformList) return activePreCachedPlatformList;
    if (activePreCachedLensList) return activePreCachedLensList;
    return snapshot?.repos?.[timeframe] ?? [];
  }, [
    snapshot,
    timeframe,
    isSavedView,
    savedRepos,
    activePreCachedPlatformList,
    activePreCachedLensList,
  ]);

  const snapshotWindowRepos = useMemo(() => {
    if (isSavedView) return savedRepos;
    return snapshot?.repos?.[timeframe] ?? [];
  }, [snapshot, timeframe, isSavedView, savedRepos]);

  const totalIndexedCount = useMemo(() => {
    if (!snapshot?.repos) return 0;
    const ids = new Set();
    for (const list of Object.values(snapshot.repos)) {
      for (const repo of list) ids.add(repo.id);
    }
    for (const winMap of Object.values(snapshot.platforms ?? {})) {
      for (const list of Object.values(winMap ?? {})) {
        for (const repo of list) ids.add(repo.id);
      }
    }
    for (const list of Object.values(snapshot.lenses ?? {})) {
      for (const repo of list) ids.add(repo.id);
    }
    return ids.size;
  }, [snapshot]);

  const availableLanguages = useMemo(() => {
    const counts = new Map();
    for (const repo of baseRepos) {
      if (repo.language && repo.language !== 'Unknown') {
        counts.set(repo.language, (counts.get(repo.language) ?? 0) + 1);
      }
    }
    for (const lang of POPULAR_LANGUAGES) {
      if (!counts.has(lang)) counts.set(lang, 0);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));
  }, [baseRepos]);

  const topTrendingTopics = useMemo(() => {
    const counts = new Map();
    for (const repo of snapshotWindowRepos) {
      for (const topic of repo.topics) {
        counts.set(topic, (counts.get(topic) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 7)
      .map(([name]) => name);
  }, [snapshotWindowRepos]);

  const platformCounts = useMemo(() => {
    const map = {};
    for (const p of PLATFORMS) {
      if (p.id === 'All') {
        map[p.id] = snapshotWindowRepos.length;
      } else if (!isSavedView && Array.isArray(snapshot?.platforms?.[p.id]?.[timeframe])) {
        map[p.id] = snapshot.platforms[p.id][timeframe].length;
      } else {
        map[p.id] = snapshotWindowRepos.filter((repo) => matchesPlatform(repo, p.id)).length;
      }
    }
    return map;
  }, [snapshot, snapshotWindowRepos, timeframe, isSavedView]);

  const lensCounts = useMemo(() => {
    const map = {};
    for (const item of LENSES) {
      if (item.id === 'All') {
        map[item.id] = snapshotWindowRepos.length;
      } else if (
        !isSavedView &&
        item.id === 'GoodFirstIssues' &&
        Array.isArray(snapshot?.lenses?.goodFirstIssues)
      ) {
        map[item.id] = snapshot.lenses.goodFirstIssues.length;
      } else {
        map[item.id] = snapshotWindowRepos.filter((repo) => matchesLens(repo, item.id)).length;
      }
    }
    return map;
  }, [snapshot, snapshotWindowRepos, isSavedView]);

  const filteredRepos = useMemo(() => {
    const source = liveResults ?? baseRepos;
    const needle = query.trim().toLowerCase();
    const skipClientPlatformMatch = Boolean(!liveResults && activePreCachedPlatformList);
    const skipClientLensMatch = Boolean(!liveResults && activePreCachedLensList);

    const filtered = source.filter((repo) => {
      if (
        !liveResults &&
        !skipClientPlatformMatch &&
        platform !== 'All' &&
        !matchesPlatform(repo, platform)
      ) {
        return false;
      }
      if (
        !liveResults &&
        !skipClientLensMatch &&
        lens !== 'All' &&
        !matchesLens(repo, lens)
      ) {
        return false;
      }
      if (!liveResults && language !== 'All' && repo.language !== language) {
        return false;
      }
      if (!needle) return true;
      return (
        repo.fullName.toLowerCase().includes(needle) ||
        repo.description.toLowerCase().includes(needle) ||
        repo.language.toLowerCase().includes(needle) ||
        repo.topics.some((t) => t.toLowerCase().includes(needle))
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'velocity') return getStarsPerDay(b) - getStarsPerDay(a);
      if (sortBy === 'forks') return b.forks - a.forks;
      if (sortBy === 'updated') {
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }
      return b.stars - a.stars;
    });
  }, [
    baseRepos,
    liveResults,
    activePreCachedPlatformList,
    activePreCachedLensList,
    platform,
    lens,
    language,
    query,
    sortBy,
  ]);

  async function handleLiveSearch(e) {
    if (e) e.preventDefault();
    const reqId = ++liveReqIdRef.current;
    try {
      setLiveLoading(true);
      setLiveError('');
      const items = await searchGitHubLive({ timeframe, language, platform, lens, query });
      if (liveReqIdRef.current === reqId) {
        setLiveResults(items);
        setPage(1);
      }
    } catch (err) {
      if (liveReqIdRef.current === reqId) {
        setLiveError(err.message || 'Live search failed.');
      }
    } finally {
      if (liveReqIdRef.current === reqId) {
        setLiveLoading(false);
      }
    }
  }

  const activeWindow = isSavedView
    ? { id: 'saved', label: 'Saved Shortlist', subtitle: 'Bookmarked repositories stored locally in your browser' }
    : (TIMEFRAMES.find((t) => t.id === timeframe) ?? TIMEFRAMES[0]);
  const updatedLabel = snapshot?.generatedAt
    ? new Date(snapshot.generatedAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Loading';
  const spotlightList = snapshot?.repos?.[isSavedView ? 'daily' : timeframe] ?? [];
  const spotlightRepo = spotlightList[0] ?? null;
  const topLanguage = availableLanguages[0]?.count > 0 ? availableLanguages[0] : null;
  const totalPages = Math.max(1, Math.ceil(filteredRepos.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedRepos = filteredRepos.slice(startIndex, startIndex + pageSize);

  return (
    <>
      <StarfieldBackground theme={theme} />
      <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <a href="./" className="brand">
            <div className="brand-mark">
              <Flame size={20} />
            </div>
            <div>
              <span className="brand-title">GitHub Pulse</span>
              <span className="brand-sub">Daily Open-Source Radar</span>
            </div>
          </a>

          <div className="topbar-actions">
            <span className="snapshot-badge" title={snapshot?.generatedAt || ''}>
              <span className="pulse-dot" />
              Updated {updatedLabel}
            </span>

            <button
              type="button"
              className={`share-btn ${shareCopied ? 'copied' : ''}`}
              onClick={handleCopyShareLink}
              title="Copy shareable link with current filters"
            >
              {shareCopied ? <Check size={15} /> : <Share2 size={15} />}
              <span>{shareCopied ? 'Copied link' : 'Share'}</span>
            </button>

            <button
              type="button"
              className="icon-button theme-toggle-btn"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Toggle color theme"
              title="Toggle dark/light mode"
            >
              <span className="theme-icon-wrap" key={theme}>
                {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="main-content">
        <section className="hero-section">
          <div className="hero-copy">
            <div className="hero-kicker">
              <Sparkles size={13} />
              <span>Daily Snapshot · Zero Sign-Up · Open Source</span>
            </div>
            <h1>
              Track the <span className="hero-gradient">fastest-rising</span> repos on
              GitHub.
            </h1>
            <p className="hero-lead">
              Browse daily, weekly, monthly, and all-time top-starred repositories—filtered
              by language, topic, or live across all of GitHub.
            </p>

            <div className="hero-stats">
              <div className="stat-card">
                <span className="stat-value">
                  {totalIndexedCount > 0 ? totalIndexedCount : '400'}
                </span>
                <span className="stat-label">Repos indexed daily</span>
              </div>
              <div className="stat-card">
                <span className="stat-value">
                  {spotlightRepo ? formatCompactNumber(spotlightRepo.stars) : '—'}
                </span>
                <span className="stat-label">#1 in {activeWindow.label}</span>
              </div>
              <div className="stat-card">
                <span className="stat-value">
                  {topLanguage ? topLanguage.name : '—'}
                </span>
                <span className="stat-label">
                  Top language {topLanguage ? `(${topLanguage.count})` : ''}
                </span>
              </div>
            </div>

            {topTrendingTopics.length > 0 && (
              <div className="hero-topics">
                <span className="hero-topics-label">Hot topics:</span>
                {topTrendingTopics.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    className={`hero-topic-pill ${query === topic ? 'active' : ''}`}
                    onClick={() =>
                      handleTopicClick(query === topic ? '' : topic)
                    }
                  >
                    #{topic}
                  </button>
                ))}
              </div>
            )}
          </div>

          {spotlightRepo && (
            <aside
              ref={spotlightRef}
              className="spotlight-card"
              aria-label="Top ranked repository"
            >
              <div className="spotlight-top">
                <span className="spotlight-badge">
                  <Trophy size={13} />
                  #1 {activeWindow.label}
                </span>
                <span className="spotlight-stars">
                  <Star size={14} className="star-icon" />
                  {formatCompactNumber(spotlightRepo.stars)}
                </span>
              </div>

              <div className="spotlight-owner-row">
                {spotlightRepo.owner.avatarUrl ? (
                  <img
                    className="spotlight-avatar"
                    src={spotlightRepo.owner.avatarUrl}
                    alt={`${spotlightRepo.owner.login} avatar`}
                  />
                ) : null}
                <a
                  className="spotlight-title"
                  href={spotlightRepo.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className="repo-owner">{spotlightRepo.owner.login}/</span>
                  <span>{spotlightRepo.name}</span>
                </a>
              </div>

              <p className="spotlight-desc">
                {spotlightRepo.description || 'No description provided.'}
              </p>

              <div className="spotlight-meta">
                {spotlightRepo.language && spotlightRepo.language !== 'Unknown' && (
                  <span className="meta-item">
                    <span
                      className="lang-dot"
                      style={{
                        backgroundColor: getLanguageColor(spotlightRepo.language),
                      }}
                    />
                    {spotlightRepo.language}
                  </span>
                )}
                <span className="meta-item">
                  <GitFork size={13} />
                  {formatCompactNumber(spotlightRepo.forks)} forks
                </span>
              </div>

              <div className="spotlight-actions">
                <a
                  className="spotlight-primary-btn"
                  href={spotlightRepo.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>Explore Repo</span>
                  <ArrowUpRight size={15} />
                </a>
                <button
                  type="button"
                  className="spotlight-secondary-btn"
                  onClick={() => {
                    const rect = spotlightRef.current?.getBoundingClientRect();
                    setExpandedState({
                      repo: spotlightRepo,
                      originRect: rect
                        ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
                        : null,
                    });
                  }}
                  title="Expand repo details & README"
                >
                  <Maximize2 size={14} />
                  <span>Details</span>
                </button>
                <button
                  type="button"
                  className={`spotlight-secondary-btn ${spotlightCopied ? 'copied' : ''}`}
                  onClick={() => handleCopySpotlightClone(spotlightRepo.htmlUrl)}
                >
                  <span className="clone-icon-wrap" key={spotlightCopied ? 'check' : 'copy'}>
                    {spotlightCopied ? <Check size={14} /> : <Copy size={14} />}
                  </span>
                  <span>{spotlightCopied ? 'Copied!' : 'Clone'}</span>
                </button>
              </div>
            </aside>
          )}
        </section>

        <section className="controls-panel">
          <nav className="tabs" aria-label="Timeframe">
            {TIMEFRAMES.map((tab) => {
              const Icon = TAB_ICONS[tab.id];
              const isActive = timeframe === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`tab-button ${isActive ? 'active' : ''}`}
                  onClick={() => handleTimeframeChange(tab.id)}
                >
                  <Icon size={15} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              className={`tab-button tab-saved ${isSavedView ? 'active' : ''}`}
              onClick={() => handleTimeframeChange('saved')}
            >
              <Bookmark size={15} className={isSavedView || savedRepos.length > 0 ? 'bookmark-filled' : ''} />
              <span>Saved</span>
              <span className="pill-count">{savedRepos.length}</span>
            </button>
          </nav>

          <form className="search-row" onSubmit={handleLiveSearch}>
            <div className="search-box">
              <Search size={16} className="search-icon" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                  if (liveResults) setLiveResults(null);
                }}
                placeholder="Search repos, topics, or descriptions... (press /)"
                aria-label="Search repositories"
              />
              {query && (
                <button
                  type="button"
                  className="clear-btn"
                  onClick={() => {
                    setQuery('');
                    setPage(1);
                    setLiveResults(null);
                  }}
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <select
              className="select-control"
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value)}
              aria-label="Filter by programming language"
            >
              <option value="All">All Languages</option>
              {availableLanguages.map(({ name, count }) => (
                <option key={name} value={name}>
                  {name} {count > 0 ? `(${count})` : ''}
                </option>
              ))}
            </select>

            <select
              className="select-control"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              aria-label="Sort repositories"
            >
              <option value="stars">Sort: Stars</option>
              <option value="velocity">Sort: Fastest Rising (★/day)</option>
              <option value="forks">Sort: Forks</option>
              <option value="updated">Sort: Recently pushed</option>
            </select>

            <button
              type="submit"
              className="live-search-btn"
              disabled={liveLoading}
              title="Query GitHub Search API directly for full coverage"
            >
              <Globe size={15} className={liveLoading ? 'spin-icon' : ''} />
              <span>{liveLoading ? 'Searching...' : 'Search GitHub Live'}</span>
            </button>
          </form>

          <div className="platform-pills" aria-label="Filter by platform">
            <span className="filter-group-label">Platform:</span>
            {PLATFORMS.map((p) => {
              const Icon = PLATFORM_ICONS[p.id];
              const isActive = platform === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`platform-pill ${isActive ? 'active' : ''}`}
                  onClick={() =>
                    handlePlatformChange(p.id === platform && p.id !== 'All' ? 'All' : p.id)
                  }
                >
                  <Icon size={14} />
                  <span>{p.label}</span>
                  {p.id !== 'All' && platformCounts[p.id] > 0 && (
                    <span className="pill-count">{platformCounts[p.id]}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="platform-pills" aria-label="Filter by curated developer lens">
            <span className="filter-group-label">Lens:</span>
            {LENSES.map((item) => {
              const Icon = LENS_ICONS[item.id];
              const isActive = lens === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`platform-pill lens-pill ${isActive ? 'active' : ''}`}
                  onClick={() =>
                    handleLensChange(item.id === lens && item.id !== 'All' ? 'All' : item.id)
                  }
                >
                  <Icon size={14} />
                  <span>{item.label}</span>
                  {item.id !== 'All' && lensCounts[item.id] > 0 && (
                    <span className="pill-count">{lensCounts[item.id]}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="language-pills" aria-label="Quick language filters">
            <button
              type="button"
              className={`lang-pill ${language === 'All' ? 'active' : ''}`}
              onClick={() => handleLanguageChange('All')}
            >
              All
            </button>
            {availableLanguages.slice(0, 10).map(({ name }) => (
              <button
                key={name}
                type="button"
                className={`lang-pill ${language === name ? 'active' : ''}`}
                onClick={() => handleLanguageChange(name === language ? 'All' : name)}
              >
                <span
                  className="lang-dot"
                  style={{ backgroundColor: getLanguageColor(name) }}
                />
                <span>{name}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="results-header" ref={resultsHeaderRef}>
          <div>
            <h2>{activeWindow.label}</h2>
            <p className="results-subtitle">
              {liveResults ? (
                <>
                  Showing <strong>{filteredRepos.length}</strong> live GitHub results
                  {platform !== 'All' ? ` for ${platform}` : ''}
                  {lens !== 'All' ? ` · ${LENSES.find((l) => l.id === lens)?.label}` : ''}
                  {language !== 'All' ? ` in ${language}` : ''}
                  {query ? ` matching "${query}"` : ''} ·{' '}
                  <button
                    type="button"
                    className="link-reset"
                    onClick={() => {
                      setLiveResults(null);
                      setPage(1);
                    }}
                  >
                    Back to daily snapshot
                  </button>
                </>
              ) : (
                <>
                  {activeWindow.subtitle}
                  {platform !== 'All' ? ` · ${platform}` : ''}
                  {lens !== 'All' ? ` · ${LENSES.find((l) => l.id === lens)?.label}` : ''} ·{' '}
                  <strong>{filteredRepos.length}</strong>{' '}
                  {filteredRepos.length === 1 ? 'repository' : 'repositories'}
                </>
              )}
            </p>
          </div>
          <div className="results-actions">
            {isSavedView && savedRepos.length > 0 && (
              <>
                <button
                  type="button"
                  className="reset-filters-btn export-btn"
                  onClick={() => exportSavedAsMarkdown(filteredRepos)}
                  title="Download saved shortlist as Markdown"
                >
                  <FileText size={14} />
                  <span>Export .md</span>
                </button>
                <button
                  type="button"
                  className="reset-filters-btn export-btn"
                  onClick={() => exportSavedAsJson(filteredRepos)}
                  title="Download saved shortlist as JSON"
                >
                  <FileJson size={14} />
                  <span>Export .json</span>
                </button>
                <button
                  type="button"
                  className="reset-filters-btn danger-btn"
                  onClick={handleClearSaved}
                  title="Clear all saved repositories"
                >
                  <Trash2 size={14} />
                  <span>Clear saved</span>
                </button>
              </>
            )}
            {(query || language !== 'All' || platform !== 'All' || lens !== 'All') && (
              <button
                type="button"
                className="reset-filters-btn"
                onClick={() => {
                  setQuery('');
                  setPlatform('All');
                  setLens('All');
                  handleLanguageChange('All');
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        </section>

        {snapshotError && !liveResults && (
          <div className="status-banner error">
            <span>{snapshotError}</span>
            <button type="button" className="live-search-btn" onClick={handleLiveSearch}>
              Load Live from GitHub
            </button>
          </div>
        )}

        {liveError && (
          <div className="status-banner error">
            <span>{liveError}</span>
          </div>
        )}

        {loadingSnapshot && !snapshot ? (
          <div className="repo-grid">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="repo-card skeleton" />
            ))}
          </div>
        ) : filteredRepos.length === 0 ? (
          isSavedView && savedRepos.length === 0 ? (
            <div className="empty-state">
              <p>
                No saved repositories yet. Click the <strong>Bookmark</strong> icon on any
                card to build your shortlist.
              </p>
              <button
                type="button"
                className="live-search-btn"
                onClick={() => handleTimeframeChange('daily')}
              >
                <Flame size={15} />
                <span>Browse Today&apos;s Repos</span>
              </button>
            </div>
          ) : (
            <div className="empty-state">
              <p>
                No repositories matched{' '}
                <strong>
                  {[platform !== 'All' ? platform : '', language !== 'All' ? language : '', query]
                    .filter(Boolean)
                    .join(' · ')}
                </strong>{' '}
                in {isSavedView ? 'your saved shortlist' : `the cached ${activeWindow.label.toLowerCase()} list`}.
              </p>
              {!isSavedView && (
                <button
                  type="button"
                  className="live-search-btn"
                  onClick={handleLiveSearch}
                  disabled={liveLoading}
                >
                  <Globe size={15} className={liveLoading ? 'spin-icon' : ''} />
                  <span>
                    {liveLoading ? 'Searching GitHub...' : 'Search all of GitHub instead'}
                  </span>
                </button>
              )}
            </div>
          )
        ) : (
          <>
            <div
              className="repo-grid"
              key={`${timeframe}-${platform}-${lens}-${language}-${currentPage}-${sortBy}-${liveResults ? 'live' : 'snap'}`}
            >
              {paginatedRepos.map((repo, index) => (
                <RepoCard
                  key={repo.id}
                  repo={repo}
                  rank={startIndex + index + 1}
                  isSaved={savedIdSet.has(repo.id)}
                  onToggleSave={handleToggleSave}
                  onTopicClick={handleTopicClick}
                  onLanguageClick={handleLanguageChange}
                  onExpand={(repo, originRect) => setExpandedState({ repo, originRect })}
                />
              ))}
            </div>

            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={filteredRepos.length}
              pageSize={pageSize}
              onPageChange={handlePageChange}
              onPageSizeChange={handlePageSizeChange}
            />
          </>
        )}
      </main>

      {expandedState && (
        <RepoDetailModal
          key={expandedState.repo.id}
          repo={expandedState.repo}
          originRect={expandedState.originRect}
          isSaved={savedIdSet.has(expandedState.repo.id)}
          onToggleSave={handleToggleSave}
          onClose={() => setExpandedState(null)}
          onTopicClick={handleTopicClick}
          onLanguageClick={handleLanguageChange}
        />
      )}

      {showScrollTop && (
        <button
          type="button"
          className="scroll-top-btn"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          title="Back to top"
        >
          <ArrowUp size={18} />
        </button>
      )}

      <footer className="footer">
        <p>
          GitHub Pulse · Built with React &amp; Vite · Auto-refreshed daily via GitHub
          Actions
        </p>
      </footer>
      </div>
    </>
  );
}
