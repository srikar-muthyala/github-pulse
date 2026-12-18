const REPO_NAME_RE = /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/;

function isValidRepoName(fullName) {
  if (typeof fullName !== 'string' || !REPO_NAME_RE.test(fullName)) {
    return false;
  }
  const [owner, repo] = fullName.split('/');
  return (
    owner !== '.' &&
    owner !== '..' &&
    repo !== '.' &&
    repo !== '..'
  );
}

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Ghpulse-Readme': '1',
      ...extraHeaders,
    },
  });
}

export async function onRequestGet(context) {
  const reqUrl = new URL(context.request.url);
  const fullName = reqUrl.searchParams.get('repo')?.trim() ?? '';

  if (!isValidRepoName(fullName)) {
    return jsonResponse(
      { error: 'Invalid repository identifier.' },
      400,
      { 'Cache-Control': 'no-store' },
    );
  }

  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const cacheKey = new Request(
    `${reqUrl.origin}/api/readme?repo=${encodeURIComponent(fullName)}`,
    { method: 'GET' },
  );

  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      return cached;
    }
  }

  try {
    const upstream = await fetch(
      `https://api.github.com/repos/${fullName}/readme`,
      {
        headers: {
          Accept: 'application/vnd.github.html+json',
          'User-Agent': 'GitHub-Pulse-Pages',
        },
      },
    );

    if (upstream.status === 404) {
      const notFound = jsonResponse(
        { error: 'README not found.' },
        404,
        { 'Cache-Control': 'public, max-age=900, s-maxage=1800' },
      );
      if (cache) context.waitUntil(cache.put(cacheKey, notFound.clone()));
      return notFound;
    }

    if (upstream.status === 403 || upstream.status === 429) {
      return jsonResponse(
        { error: 'GitHub README rate limit reached. Open on GitHub to view full README.' },
        upstream.status,
        { 'Cache-Control': 'no-store' },
      );
    }

    if (!upstream.ok) {
      return jsonResponse(
        { error: `Could not load README (${upstream.status}).` },
        502,
        { 'Cache-Control': 'no-store' },
      );
    }

    const html = await upstream.text();
    const response = new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=1800, s-maxage=3600',
        'X-Ghpulse-Readme': '1',
      },
    });

    if (cache) {
      context.waitUntil(cache.put(cacheKey, response.clone()));
    }
    return response;
  } catch {
    return jsonResponse(
      { error: 'Failed to reach GitHub for README.' },
      502,
      { 'Cache-Control': 'no-store' },
    );
  }
}
