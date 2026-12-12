import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = resolve(__dirname, '../public/data/repos.json');
const SITEMAP_PATH = resolve(__dirname, '../public/sitemap.xml');
const SITE_URL = 'https://ghpulse.pages.dev/';

function sleep(ms) {
  return new Promise((resolveTimer) => setTimeout(resolveTimer, ms));
}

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
    license:
      item.license?.spdx_id && item.license.spdx_id !== 'NOASSERTION'
        ? item.license.spdx_id
        : null,
    createdAt: item.created_at,
    updatedAt: item.pushed_at ?? item.updated_at,
  };
}

/** Query GitHub Search API for a given qualifier string, retrying once if rate-limited. */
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

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const res = await fetch(url, { headers });
    if (res.ok) {
      const data = await res.json();
      return (data.items ?? []).map(normalizeRepo);
    }

    if ((res.status === 403 || res.status === 429) && attempt === 0) {
      const resetSec = Number(res.headers.get('x-ratelimit-reset') || 0);
      const waitMs = resetSec
        ? Math.min(65_000, Math.max(5_000, resetSec * 1000 - Date.now() + 1500))
        : 62_000;
      console.log(`Rate limit hit; waiting ${Math.round(waitMs / 1000)}s before retry...`);
      await sleep(waitMs);
      continue;
    }

    const body = await res.text();
    throw new Error(`GitHub API ${res.status} for "${query}": ${body.slice(0, 200)}`);
  }

  return [];
}

function buildLookupMap(list) {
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
  return { rankMap, starMap };
}

/** Load previous snapshot ranks/stars per window and platform to compute rank deltas. */
async function loadPreviousSnapshot() {
  try {
    const raw = await readFile(OUTPUT_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const repos = {};
    for (const [winKey, list] of Object.entries(parsed?.repos ?? {})) {
      repos[winKey] = buildLookupMap(list);
    }
    const platforms = {};
    for (const [platformName, winObj] of Object.entries(parsed?.platforms ?? {})) {
      platforms[platformName] = {};
      for (const [winKey, list] of Object.entries(winObj ?? {})) {
        platforms[platformName][winKey] = buildLookupMap(list);
      }
    }
    const lenses = {};
    for (const [lensKey, list] of Object.entries(parsed?.lenses ?? {})) {
      lenses[lensKey] = buildLookupMap(list);
    }
    return { repos, platforms, lenses };
  } catch {
    return { repos: {}, platforms: {}, lenses: {} };
  }
}

function annotateWithDeltas(items, prev) {
  return items.map((repo, idx) => {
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
}

async function main() {
  const previous = await loadPreviousSnapshot();
  const hasToken = Boolean(process.env.GITHUB_TOKEN);
  const paceMs = hasToken ? 250 : 6500;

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
    results[key] = annotateWithDeltas(items, previous.repos[key]);
    console.log(`  -> ${results[key].length} repositories`);
  }

  const platformQueries = {
    Windows: {
      daily: `windows created:>=${daysAgoISO(2)} stars:>2`,
      weekly: `windows created:>=${daysAgoISO(7)} stars:>5`,
      monthly: `windows created:>=${daysAgoISO(30)} stars:>15`,
      allTime: 'windows stars:>5000',
    },
    Android: {
      daily: `android created:>=${daysAgoISO(2)} stars:>2`,
      weekly: `android created:>=${daysAgoISO(7)} stars:>5`,
      monthly: `android created:>=${daysAgoISO(30)} stars:>15`,
      allTime: 'android stars:>5000',
    },
  };

  const platformResults = {};
  for (const [platformName, winQueries] of Object.entries(platformQueries)) {
    platformResults[platformName] = {};
    for (const [winKey, q] of Object.entries(winQueries)) {
      await sleep(paceMs);
      console.log(`Fetching ${platformName} (${winKey}): ${q}`);
      const items = await fetchSearch(q, 50);
      platformResults[platformName][winKey] = annotateWithDeltas(
        items,
        previous.platforms?.[platformName]?.[winKey],
      );
      console.log(`  -> ${platformResults[platformName][winKey].length} repositories`);
    }
  }

  await sleep(paceMs);
  const gfiQuery = `good-first-issues:>2 pushed:>=${daysAgoISO(14)} stars:>100`;
  console.log(`Fetching Good First Issues: ${gfiQuery}`);
  const gfiItems = await fetchSearch(gfiQuery, 50);
  const lensesResults = {
    goodFirstIssues: annotateWithDeltas(gfiItems, previous.lenses?.goodFirstIssues),
  };
  console.log(`  -> ${lensesResults.goodFirstIssues.length} repositories`);

  const payload = {
    generatedAt: new Date().toISOString(),
    windows: {
      daily: { label: 'Trending Today', since: daysAgoISO(2) },
      weekly: { label: 'This Week', since: daysAgoISO(7) },
      monthly: { label: 'This Month', since: daysAgoISO(30) },
      allTime: { label: 'Top Starred', since: null },
    },
    repos: results,
    platforms: platformResults,
    lenses: lensesResults,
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
