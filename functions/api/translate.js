const MAX_TEXTS = 40;
const MAX_TEXT_CHARS = 1600;

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function translateWithGoogle(text, targetLang) {
  const url = new URL('https://translate.googleapis.com/translate_a/single');
  url.searchParams.set('client', 'gtx');
  url.searchParams.set('sl', 'auto');
  url.searchParams.set('tl', targetLang);
  url.searchParams.set('dt', 't');
  url.searchParams.set('q', text);

  const res = await fetch(url.toString(), {
    headers: {
      'User-Agent': 'Mozilla/5.0',
      Accept: 'application/json, text/plain, */*',
    },
  });

  if (!res.ok) {
    throw new Error(`Google Translate HTTP ${res.status}`);
  }

  const data = await res.json();
  if (!Array.isArray(data?.[0])) {
    throw new Error('Unexpected Google Translate payload');
  }

  const translated = data[0]
    .map((segment) => (Array.isArray(segment) ? segment[0] : ''))
    .join('');
  const detectedLang = typeof data[2] === 'string' ? data[2] : null;
  return { translated, detectedLang };
}

async function translateWithMyMemory(text, targetLang) {
  const trimmed = text.slice(0, 450);
  const url = new URL('https://api.mymemory.translated.net/get');
  url.searchParams.set('q', trimmed);
  url.searchParams.set('langpair', `Autodetect|${targetLang}`);

  const res = await fetch(url.toString(), {
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    throw new Error(`MyMemory HTTP ${res.status}`);
  }

  const data = await res.json();
  if (data?.responseStatus !== 200 || !data?.responseData?.translatedText) {
    throw new Error(data?.responseDetails || 'MyMemory translation failed');
  }

  return { translated: data.responseData.translatedText, detectedLang: null };
}

async function translateSingle(text, targetLang) {
  if (!text || !text.trim()) {
    return { translated: text, detectedLang: null };
  }

  try {
    return await translateWithGoogle(text, targetLang);
  } catch {
    return translateWithMyMemory(text, targetLang);
  }
}

export async function onRequestPost(context) {
  try {
    const body = await context.request.json();
    const rawTexts = Array.isArray(body?.texts) ? body.texts : [];
    const targetLang =
      typeof body?.targetLang === 'string' && /^[a-z]{2}(-[A-Z]{2})?$/.test(body.targetLang)
        ? body.targetLang
        : 'en';

    if (rawTexts.length === 0) {
      return jsonResponse({ translations: [], detectedLang: null });
    }

    const texts = rawTexts
      .slice(0, MAX_TEXTS)
      .map((item) => (typeof item === 'string' ? item.slice(0, MAX_TEXT_CHARS) : ''));

    // Translate sequentially in small batches of 6 to avoid throttling
    const translations = new Array(texts.length);
    let detectedLang = null;

    for (let i = 0; i < texts.length; i += 6) {
      const slice = texts.slice(i, i + 6);
      const results = await Promise.all(
        slice.map((t) => translateSingle(t, targetLang)),
      );
      results.forEach((res, offset) => {
        translations[i + offset] = res.translated;
        if (!detectedLang && res.detectedLang && res.detectedLang !== targetLang) {
          detectedLang = res.detectedLang;
        }
      });
    }

    return jsonResponse({ translations, detectedLang });
  } catch {
    return jsonResponse({ error: 'Translation request failed.' }, 502);
  }
}
