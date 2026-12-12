import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = resolve(__dirname, '../public/data/repos.json');
const SITEMAP_PATH = resolve(__dirname, '../public/sitemap.xml');
const SITE_URL = 'https://ghpulse.pages.dev/';

/** Format a Date N days ago as YYYY-MM-DD (UTC). */
function daysAgoISO(days) {
  const d = new Date(Date.now() - days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

/** Normalize GitHub search item into a compact object for the static frontend. */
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
    license: item.license?.spdx_id && item.license.spdx_id !== 'NOASSERTION' ? item.license.spdx_id : null,
    createdAt: item.created_at,
    updatedAt: item.pushed_at ?? item.updated_at,
  };
}

/** Query GitHub Search API for a given qualifier string. */
async function fetchSearch(query, perPage = 100) {
  const url = new URL('https://api.github.com/search/repositories');
  url.searchParams.set('q', query);
  url.searchParams.set('sort', 'stars');
  url.searchParams.set('order', 'desc');
  url.searchParams.set('per_page', String(perPage));

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'github-pulse-daily-fetcher',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const res = await fetch(url, { headers });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub API ${res.status} for "${query}": ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  return (data.items ?? []).map(normalizeRepo);
}

/** Load previous snapshot ranks/stars per window to compute daily rank deltas. */
async function loadPreviousSnapshot() {
  try {
    const raw = await readFile(OUTPUT_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const byWindow = {};
    for (const [winKey, list] of Object.entries(parsed?.repos ?? {})) {
      const rankMap = new Map();
      const starMap = new Map();
      if (Array.isArray(list)) {
        list.forEach((item, idx) => {
          if (item?.id != null) {
            rankMap.set(item.id, idx + 1);
            starMap.set(item.id, item.stars ?? 0);
          }
        });
      }
      byWindow[winKey] = { rankMap, starMap };
    }
    return byWindow;
  } catch {
    return {};
  }
}

async function main() {
  const previousByWindow = await loadPreviousSnapshot();

  // Use a 2-day window for "daily" so timezone differences never yield a sparse list.
  const queries = {
    daily: `created:>=${daysAgoISO(2)} stars:>5`,
    weekly: `created:>=${daysAgoISO(7)} stars:>20`,
    monthly: `created:>=${daysAgoISO(30)} stars:>50`,
    allTime: 'stars:>25000',
  };

  const results = {};
  for (const [key, q] of Object.entries(queries)) {
    console.log(`Fetching ${key}: ${q}`);
    const items = await fetchSearch(q, 100);
    const prev = previousByWindow[key];
    results[key] = items.map((repo, idx) => {
      if (!prev) {
        return { ...repo, isNew: false, rankDelta: null, starDelta: null };
      }
      const prevRank = prev.rankMap.get(repo.id);
      const prevStars = prev.starMap.get(repo.id);
      if (prevRank === undefined) {
        return { ...repo, isNew: true, rankDelta: null, starDelta: null };
      }
      const rankDelta = prevRank - (idx + 1);
      const starDelta = prevStars !== undefined ? repo.stars - prevStars : null;
      return {
        ...repo,
        isNew: false,
        rankDelta,
        starDelta: starDelta && starDelta > 0 ? starDelta : null,
      };
    });
    console.log(`  -> ${results[key].length} repositories`);
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    windows: {
      daily: { label: 'Trending Today', since: daysAgoISO(2) },
      weekly: { label: 'This Week', since: daysAgoISO(7) },
      monthly: { label: 'This Month', since: daysAgoISO(30) },
      allTime: { label: 'Top Starred', since: null },
    },
    repos: results,
  };

  await mkdir(dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`Wrote snapshot to ${OUTPUT_PATH}`);

  const today = new Date().toISOString().slice(0, 10);
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${SITE_URL}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`;
  await writeFile(SITEMAP_PATH, sitemapXml, 'utf8');
  console.log(`Updated sitemap at ${SITEMAP_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
