function parseAllowedAvatarUrl(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol !== 'https:' ||
      parsed.hostname !== 'avatars.githubusercontent.com'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function onRequestGet(context) {
  const reqUrl = new URL(context.request.url);
  const target = parseAllowedAvatarUrl(reqUrl.searchParams.get('url'));

  if (!target) {
    return new Response('Invalid avatar URL.', { status: 400 });
  }

  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const cacheKey = new Request(
    `${reqUrl.origin}/api/avatar?url=${encodeURIComponent(target.toString())}`,
    { method: 'GET' },
  );

  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      return cached;
    }
  }

  try {
    const upstream = await fetch(target.toString(), {
      headers: {
        'User-Agent': 'GitHub-Pulse-Pages',
      },
    });

    if (!upstream.ok) {
      return new Response('Avatar unavailable.', {
        status: upstream.status === 404 ? 404 : 502,
      });
    }

    const contentType = upstream.headers.get('content-type') || 'image/png';
    if (!contentType.startsWith('image/')) {
      return new Response('Invalid avatar content type.', { status: 502 });
    }

    const response = new Response(upstream.body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400, s-maxage=86400',
      },
    });

    if (cache) {
      context.waitUntil(cache.put(cacheKey, response.clone()));
    }
    return response;
  } catch {
    return new Response('Avatar fetch failed.', { status: 502 });
  }
}
