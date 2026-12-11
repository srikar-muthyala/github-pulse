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
export async function searchGitHubLive({ timeframe, language, platform = 'All', query = '' }) {
  const parts = [];
  if (query.trim()) {
    parts.push(query.trim());
  }
  const platformMeta = PLATFORMS.find((p) => p.id === platform);
  if (platformMeta?.query) {
    parts.push(platformMeta.query);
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
  } else if (!query.trim() && !platformMeta?.query) {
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
