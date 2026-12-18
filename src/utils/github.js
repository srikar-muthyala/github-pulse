export const TIMEFRAMES = [
  { id: 'daily', label: 'Today', subtitle: 'Hot new repos from the last 48 hours' },
  { id: 'weekly', label: 'This Week', subtitle: 'Top starred repos created in the last 7 days' },
  { id: 'monthly', label: 'This Month', subtitle: 'Top starred repos created in the last 30 days' },
  { id: 'allTime', label: 'All-Time', subtitle: 'Most starred repositories across GitHub' },
];

export const PLATFORMS = [
  { id: 'All', label: 'All Platforms', query: '' },
  { id: 'Windows', label: 'Windows', query: 'windows' },
  { id: 'Android', label: 'Android', query: 'android' },
  { id: 'macOS', label: 'macOS', query: 'macos' },
  { id: 'Linux', label: 'Linux', query: 'linux' },
];

const PLATFORM_RULES = {
  Windows: {
    languages: new Set(['PowerShell', 'Batchfile', 'AutoHotkey']),
    pattern:
      /\b(windows|win11|win10|win32|winui|wpf|winget|powershell|autohotkey|scoop|chocolatey|wsl2?|nsis)\b/i,
  },
  Android: {
    languages: new Set([]),
    pattern:
      /\b(android|apk|jetpack|magisk|adb|termux|lineageos|lsposed|shizuku|aosp|kotlin-android)\b/i,
  },
  macOS: {
    languages: new Set([]),
    pattern:
      /\b(macos|osx|darwin|homebrew|swiftui|appkit|xcode|apple-silicon|raycast)\b/i,
  },
  Linux: {
    languages: new Set([]),
    pattern:
      /\b(linux|ubuntu|debian|archlinux|nixos|wayland|hyprland|systemd|flatpak|appimage)\b/i,
  },
};

export function matchesPlatform(repo, platform) {
  if (!platform || platform === 'All') return true;
  const rule = PLATFORM_RULES[platform];
  if (!rule) return true;
  if (rule.languages.has(repo.language)) return true;
  const haystack = `${repo.fullName} ${repo.description} ${repo.topics.join(' ')}`;
  return rule.pattern.test(haystack);
}

export const LENSES = [
  { id: 'All', label: 'All Lenses', query: '' },
  { id: 'AI', label: 'AI & Agents', query: '(ai OR llm OR agent OR mcp)' },
  { id: 'SelfHosted', label: 'Self-Hosted', query: '(self-hosted OR homelab OR docker)' },
  { id: 'CLI', label: 'CLI Tools', query: '(cli OR terminal OR tui)' },
  { id: 'GoodFirstIssues', label: 'Good First Issues', query: 'good-first-issues:>2' },
];

const LENS_PATTERNS = {
  AI: /\b(ai|llm|agent|agents|mcp|rag|openai|anthropic|ollama|langchain|gpt|claude|gemini|inference|diffusion|neural|transformer|copilot)\b/i,
  SelfHosted: /\b(self-hosted|selfhosted|homelab|docker|docker-compose|kubernetes|k8s|local-first|privacy|nas|reverse-proxy)\b/i,
  CLI: /\b(cli|terminal|tui|command-line|shell|zsh|fish|bash|dotfiles|console)\b/i,
  GoodFirstIssues: /\b(good-first-issue|good-first-issues|help-wanted|hacktoberfest|contributions-welcome|beginner-friendly)\b/i,
};

export function matchesLens(repo, lens) {
  if (!lens || lens === 'All') return true;
  const pattern = LENS_PATTERNS[lens];
  if (!pattern) return true;
  const haystack = `${repo.fullName} ${repo.description} ${repo.topics.join(' ')}`;
  return pattern.test(haystack);
}

export const LANGUAGE_COLORS = {
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Python: '#3572A5',
  Rust: '#dea584',
  Go: '#00ADD8',
  Java: '#b07219',
  'C++': '#f34b7d',
  C: '#555555',
  'C#': '#178600',
  Shell: '#89e051',
  HTML: '#e34c26',
  CSS: '#563d7c',
  Vue: '#41b883',
  Svelte: '#ff3e00',
  Swift: '#F05138',
  Kotlin: '#A97BFF',
  Dart: '#00B4AB',
  Ruby: '#701516',
  PHP: '#4F5D95',
  Jupyter: '#DA5B0B',
  'Jupyter Notebook': '#DA5B0B',
  Markdown: '#083fa1',
  Zig: '#ec915c',
  Lua: '#000080',
};

export function getLanguageColor(language) {
  return LANGUAGE_COLORS[language] ?? '#8b949e';
}

export function formatCompactNumber(num) {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(num);
}

export function formatRelativeDate(isoString) {
  if (!isoString) return '';
  const diffMs = Date.now() - new Date(isoString).getTime();
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours < 1) return 'just now';
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

export function getStarsPerDay(repo) {
  if (!repo?.stars || !repo?.createdAt) return 0;
  const createdMs = new Date(repo.createdAt).getTime();
  if (!Number.isFinite(createdMs)) return 0;
  const ageDays = Math.max(1, (Date.now() - createdMs) / 86_400_000);
  return repo.stars / ageDays;
}

export function getReleaseBadgeLabel(repo) {
  if (matchesPlatform(repo, 'Android')) return 'APK / Releases';
  if (matchesPlatform(repo, 'Windows')) return 'EXE / Releases';
  return null;
}

function daysAgoISO(days) {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

/** Normalize a raw GitHub API repository item into the app shape. */
function normalizeRepo(item) {
  return {
    id: item.id,
    fullName: item.full_name,
    name: item.name,
    owner: {
      login: item.owner?.login ?? '',
      avatarUrl: item.owner?.avatar_url ?? '',
    },
    description: item.description ?? '',
    htmlUrl: item.html_url,
    homepage: item.homepage ?? '',
    language: item.language ?? 'Unknown',
    stars: item.stargazers_count ?? 0,
    forks: item.forks_count ?? 0,
    openIssues: item.open_issues_count ?? 0,
    topics: Array.isArray(item.topics) ? item.topics.slice(0, 5) : [],
    license:
      item.license?.spdx_id && item.license.spdx_id !== 'NOASSERTION'
        ? item.license.spdx_id
        : null,
    createdAt: item.created_at,
    updatedAt: item.pushed_at ?? item.updated_at,
  };
}

/**
 * Live search fallback against GitHub's public Search API.
 * Results are cached in sessionStorage to avoid redundant requests.
 */
export async function searchGitHubLive({
  timeframe,
  language,
  platform = 'All',
  lens = 'All',
  query = '',
}) {
  const parts = [];
  if (query.trim()) {
    parts.push(query.trim());
  }
  const platformMeta = PLATFORMS.find((p) => p.id === platform);
  if (platformMeta?.query) {
    parts.push(platformMeta.query);
  }
  const lensMeta = LENSES.find((l) => l.id === lens);
  if (lensMeta?.query) {
    parts.push(lensMeta.query);
  }
  if (language && language !== 'All') {
    parts.push(`language:"${language}"`);
  }
  if (timeframe === 'daily') {
    parts.push(`created:>=${daysAgoISO(2)}`);
  } else if (timeframe === 'weekly') {
    parts.push(`created:>=${daysAgoISO(7)}`);
  } else if (timeframe === 'monthly') {
    parts.push(`created:>=${daysAgoISO(30)}`);
  } else if (!query.trim() && !platformMeta?.query && !lensMeta?.query) {
    parts.push('stars:>5000');
  }

  const q = parts.join(' ').trim() || 'stars:>1000';
  const cacheKey = `gh-pulse:live:${q}`;
  const cached = sessionStorage.getItem(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }

  const url = new URL('https://api.github.com/search/repositories');
  url.searchParams.set('q', q);
  url.searchParams.set('sort', 'stars');
  url.searchParams.set('order', 'desc');
  url.searchParams.set('per_page', '50');

  const res = await fetch(url, {
    headers: { Accept: 'application/vnd.github+json' },
  });

  if (res.status === 403 || res.status === 429) {
    throw new Error('GitHub live search rate limit reached. Try again in a minute.');
  }
  if (!res.ok) {
    throw new Error(`GitHub search failed (${res.status}).`);
  }

  const data = await res.json();
  const items = (data.items ?? []).map(normalizeRepo);
  sessionStorage.setItem(cacheKey, JSON.stringify(items));
  return items;
}

const BLOCKED_TAGS = new Set([
  'SCRIPT',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'FORM',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'STYLE',
  'LINK',
  'META',
  'BASE',
]);

function isSafeHttpUrl(raw) {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (/^(javascript|vbscript|data):/i.test(trimmed)) return false;
  return true;
}

function resolveGitHubUrl(raw, fullName, mode = 'blob') {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (trimmed.startsWith('#')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  const cleanPath = trimmed.replace(/^\/+/, '');
  return `https://github.com/${fullName}/${mode}/HEAD/${cleanPath}`;
}

function extractYouTubeId(url) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      return parsed.pathname.slice(1).split('/')[0] || null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') return parsed.searchParams.get('v');
      if (parsed.pathname.startsWith('/shorts/')) {
        return parsed.pathname.split('/')[2] || null;
      }
      if (parsed.pathname.startsWith('/embed/')) {
        return parsed.pathname.split('/')[2] || null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

const INSTALL_MATCHERS = [
  { manager: 'npm', regex: /^(npm\s+(?:install|i)|npx|pnpm\s+add|bun\s+add|yarn\s+add)\s+\S+/ },
  { manager: 'pip', regex: /^(pip3?\s+install|pipx\s+install|uv\s+pip\s+install|uvx)\s+\S+/ },
  { manager: 'cargo', regex: /^cargo\s+install\s+\S+/ },
  { manager: 'go', regex: /^go\s+install\s+\S+/ },
  { manager: 'brew', regex: /^brew\s+install\s+\S+/ },
  { manager: 'winget', regex: /^(winget\s+install|scoop\s+install|choco\s+install)\s+\S+/ },
  { manager: 'docker', regex: /^docker\s+(pull|run)\s+\S+/ },
];

function extractInstallCommands(root) {
  const found = [];
  const seen = new Set();
  const seenManagers = new Set();

  const codeNodes = root.querySelectorAll('pre, code');
  for (const node of codeNodes) {
    if (found.length >= 4) break;
    const rawText = node.textContent || '';
    const lines = rawText.split(/\r?\n/);

    for (const rawLine of lines) {
      if (found.length >= 4) break;
      const cleaned = rawLine.replace(/^\s*[$>#]\s*/, '').trim();
      if (!cleaned || cleaned.length > 105 || cleaned.startsWith('#')) continue;
      if (/<[a-z_-]+>/i.test(cleaned) || cleaned.includes('example')) continue;
      if (cleaned.includes('&&') || cleaned.includes(';')) continue;

      for (const { manager, regex } of INSTALL_MATCHERS) {
        if (regex.test(cleaned) && !seen.has(cleaned) && !seenManagers.has(manager)) {
          seen.add(cleaned);
          seenManagers.add(manager);
          found.push({ manager, command: cleaned });
          break;
        }
      }
    }
  }

  return found;
}

function parseAndSanitizeReadme(rawHtml, fullName) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  const root = doc.querySelector('.markdown-body') ?? doc.body;

  const installCommands = extractInstallCommands(root);
  const videos = [];
  const seenVideos = new Set();
  const addVideo = (item) => {
    if (!item?.src || seenVideos.has(item.src)) return;
    seenVideos.add(item.src);
    videos.push(item);
  };

  // Walk DOM to remove unsafe nodes/attributes and extract playable video sources
  const elements = [...root.querySelectorAll('*')];
  for (const el of elements) {
    if (BLOCKED_TAGS.has(el.tagName)) {
      el.remove();
      continue;
    }

    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || name === 'srcdoc') {
        el.removeAttribute(attr.name);
      }
    }

    if (el.tagName === 'VIDEO') {
      const directSrc = el.getAttribute('src');
      const sourceEl = el.querySelector('source[src]');
      const rawSrc = directSrc || sourceEl?.getAttribute('src') || '';
      if (rawSrc && isSafeHttpUrl(rawSrc)) {
        const resolved = resolveGitHubUrl(rawSrc, fullName, 'raw');
        el.setAttribute('src', resolved);
        el.setAttribute('controls', '');
        el.setAttribute('playsinline', '');
        el.setAttribute('preload', 'metadata');
        addVideo({ type: 'video', src: resolved });
      }
    } else if (el.tagName === 'IMG') {
      const src = el.getAttribute('src') || el.getAttribute('data-canonical-src') || '';
      if (!isSafeHttpUrl(src)) {
        el.remove();
        continue;
      }
      el.setAttribute('src', resolveGitHubUrl(src, fullName, 'raw'));
      el.setAttribute('loading', 'lazy');
    } else if (el.tagName === 'A') {
      const href = el.getAttribute('href') || '';
      if (!isSafeHttpUrl(href)) {
        el.removeAttribute('href');
        continue;
      }
      const resolvedHref = resolveGitHubUrl(href, fullName, 'blob');
      el.setAttribute('href', resolvedHref);
      if (!resolvedHref.startsWith('#')) {
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener noreferrer');
      }
      if (/\.(mp4|webm|mov)(\?.*)?$/i.test(resolvedHref)) {
        addVideo({ type: 'video', src: resolvedHref });
      } else {
        const ytId = extractYouTubeId(resolvedHref);
        if (ytId && /^[a-zA-Z0-9_-]{6,20}$/.test(ytId)) {
          addVideo({
            type: 'youtube',
            src: `https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&mute=1&rel=0`,
          });
        }
      }
    }
  }

  return {
    readmeHtml: root.innerHTML,
    videos,
    installCommands,
  };
}

async function finalizeReadmeResponse(res, fullName, cacheKey) {
  if (res.status === 404) {
    const empty = {
      readmeHtml: '',
      videos: [],
      installCommands: [],
      missingReadme: true,
    };
    sessionStorage.setItem(cacheKey, JSON.stringify(empty));
    return empty;
  }

  if (res.status === 403 || res.status === 429) {
    throw new Error('GitHub README rate limit reached. Open on GitHub to view full README.');
  }

  if (!res.ok) {
    throw new Error(`Could not load README (${res.status}).`);
  }

  const rawHtml = await res.text();
  const parsed = parseAndSanitizeReadme(rawHtml, fullName);
  const result = { ...parsed, missingReadme: false };
  try {
    sessionStorage.setItem(cacheKey, JSON.stringify(result));
  } catch {
    // Ignore sessionStorage quota limits
  }
  return result;
}

/**
 * Fetch repository README (rendered HTML) + extract demo videos, with sessionStorage caching
 * and Cloudflare Pages edge proxy fallback when direct api.github.com access is blocked or limited.
 */
export async function fetchRepoDetails(fullName, signal) {
  const cacheKey = `gh-pulse:detail:v2:${fullName}`;
  const cached = sessionStorage.getItem(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }

  let directErr = null;
  try {
    const directRes = await fetch(`https://api.github.com/repos/${fullName}/readme`, {
      signal,
      headers: {
        Accept: 'application/vnd.github.html+json',
      },
    });
    if (directRes.ok || directRes.status === 404) {
      return await finalizeReadmeResponse(directRes, fullName, cacheKey);
    }
    directErr = new Error(
      directRes.status === 403 || directRes.status === 429
        ? 'GitHub README rate limit reached. Open on GitHub to view full README.'
        : `Could not load README (${directRes.status}).`,
    );
  } catch (err) {
    if (err?.name === 'AbortError' || signal?.aborted) {
      throw err;
    }
    directErr = err;
  }

  const proxyRes = await fetch(`./api/readme?repo=${encodeURIComponent(fullName)}`, {
    signal,
  });
  if (proxyRes.headers.get('x-ghpulse-readme') !== '1') {
    throw directErr || new Error('Could not load README preview.');
  }
  return finalizeReadmeResponse(proxyRes, fullName, cacheKey);
}

const SAVED_STORAGE_KEY = 'gh-pulse:saved:v1';

export function loadSavedRepos() {
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistSavedRepos(repos) {
  try {
    localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(repos));
  } catch {
    // Ignore localStorage quota limits
  }
}

function triggerFileDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function exportSavedAsMarkdown(repos) {
  const dateStr = new Date().toISOString().slice(0, 10);
  const lines = [
    `# GitHub Pulse — Saved Repositories (${dateStr})`,
    '',
    `Exported ${repos.length} ${repos.length === 1 ? 'repository' : 'repositories'}.`,
    '',
  ];

  repos.forEach((repo, index) => {
    const vel = Math.round(getStarsPerDay(repo));
    const meta = [
      `★ ${repo.stars.toLocaleString()}`,
      vel >= 1 ? `+${formatCompactNumber(vel)} ★/day` : null,
      repo.language && repo.language !== 'Unknown' ? repo.language : null,
      repo.license || null,
    ]
      .filter(Boolean)
      .join(' · ');

    lines.push(`## ${index + 1}. [${repo.fullName}](${repo.htmlUrl})`);
    if (meta) lines.push(`- **Stats:** ${meta}`);
    if (repo.description) lines.push(`- **Description:** ${repo.description}`);
    lines.push(`- **Clone:** \`git clone ${repo.htmlUrl}.git\``);
    lines.push(`- **Latest Release:** ${repo.htmlUrl}/releases/latest`);
    lines.push('');
  });

  triggerFileDownload(`github-pulse-saved-${dateStr}.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
}

export function exportSavedAsJson(repos) {
  const dateStr = new Date().toISOString().slice(0, 10);
  const payload = {
    exportedAt: new Date().toISOString(),
    count: repos.length,
    repositories: repos,
  };
  triggerFileDownload(
    `github-pulse-saved-${dateStr}.json`,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8',
  );
}
