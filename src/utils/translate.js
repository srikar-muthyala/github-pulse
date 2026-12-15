const SKIP_ANCESTORS = new Set(['PRE', 'CODE', 'KBD', 'SAMP', 'SVG', 'SCRIPT', 'STYLE']);
const NON_LATIN_RE =
  /\p{Script=Cyrillic}|\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Hangul}|\p{Script=Arabic}|\p{Script=Devanagari}|\p{Script=Thai}|\p{Script=Greek}|\p{Script=Hebrew}/u;

export function hasNonEnglishScript(text) {
  if (!text) return false;
  return NON_LATIN_RE.test(text);
}

function isTranslatableText(trimmed) {
  if (!trimmed || trimmed.length < 2) return false;
  if (/^https?:\/\/\S+$/i.test(trimmed)) return false;
  if (!/[\p{L}]/u.test(trimmed)) return false;
  return true;
}

function detectScriptLangHint(sample) {
  if (/[\u0400-\u04FF]/.test(sample)) return 'ru';
  if (/[\u3040-\u30FF]/.test(sample)) return 'ja';
  if (/[\uAC00-\uD7AF]/.test(sample)) return 'ko';
  if (/[\u4E00-\u9FFF]/.test(sample)) return 'zh-CN';
  if (/[\u0600-\u06FF]/.test(sample)) return 'ar';
  if (/[\u0900-\u097F]/.test(sample)) return 'hi';
  return 'Autodetect';
}

async function tryChromeBuiltInTranslator(uniqueTexts, signal) {
  if (
    typeof self === 'undefined' ||
    !('Translator' in self) ||
    !('LanguageDetector' in self)
  ) {
    return null;
  }

  try {
    const sample = uniqueTexts.slice(0, 5).join(' ').slice(0, 400);
    const detectorAvailability = await self.LanguageDetector.availability();
    if (detectorAvailability === 'unavailable') return null;

    const detector = await self.LanguageDetector.create();
    const detected = await detector.detect(sample);
    const topLang = detected?.[0]?.detectedLanguage;
    if (!topLang || topLang === 'en' || topLang === 'und') return null;

    const availability = await self.Translator.availability({
      sourceLanguage: topLang,
      targetLanguage: 'en',
    });
    if (availability !== 'available') return null;

    const translator = await self.Translator.create({
      sourceLanguage: topLang,
      targetLanguage: 'en',
    });

    const translations = [];
    for (const text of uniqueTexts) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      translations.push(await translator.translate(text));
    }
    return { translations, detectedLang: topLang };
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    return null;
  }
}

async function translateViaEdgeApi(uniqueTexts, signal) {
  const translations = [];
  let detectedLang = null;

  for (let i = 0; i < uniqueTexts.length; i += 40) {
    const chunk = uniqueTexts.slice(i, i + 40);
    const res = await fetch('./api/translate', {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texts: chunk, targetLang: 'en' }),
    });

    if (!res.ok) {
      throw new Error(`Edge translate ${res.status}`);
    }

    const data = await res.json();
    if (!Array.isArray(data?.translations)) {
      throw new Error('Invalid edge translation response');
    }
    translations.push(...data.translations);
    if (!detectedLang && data.detectedLang) {
      detectedLang = data.detectedLang;
    }
  }

  return { translations, detectedLang };
}

async function translateViaMyMemory(uniqueTexts, signal) {
  const joinedSample = uniqueTexts.slice(0, 4).join(' ');
  const hint = detectScriptLangHint(joinedSample);
  const langpair = `${hint}|en`;

  const translations = new Array(uniqueTexts.length);
  for (let i = 0; i < uniqueTexts.length; i += 4) {
    const batch = uniqueTexts.slice(i, i + 4);
    const results = await Promise.all(
      batch.map(async (text) => {
        const clipped = text.slice(0, 420);
        const url = new URL('https://api.mymemory.translated.net/get');
        url.searchParams.set('q', clipped);
        url.searchParams.set('langpair', langpair);

        const res = await fetch(url.toString(), { signal });
        if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
        const data = await res.json();
        if (data?.responseStatus !== 200 || !data?.responseData?.translatedText) {
          throw new Error(data?.responseDetails || 'Translation limit reached');
        }
        return data.responseData.translatedText;
      }),
    );

    results.forEach((val, offset) => {
      translations[i + offset] = val;
    });
  }

  return { translations, detectedLang: hint === 'Autodetect' ? null : hint };
}

async function translateTextArray(uniqueTexts, signal) {
  const onDevice = await tryChromeBuiltInTranslator(uniqueTexts, signal);
  if (onDevice) return onDevice;

  try {
    return await translateViaEdgeApi(uniqueTexts, signal);
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    return translateViaMyMemory(uniqueTexts, signal);
  }
}

function collectTranslatableNodes(root) {
  const nodes = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);

  let current = walker.nextNode();
  while (current) {
    let parent = current.parentElement;
    let skip = false;
    while (parent && parent !== root) {
      if (SKIP_ANCESTORS.has(parent.tagName)) {
        skip = true;
        break;
      }
      parent = parent.parentElement;
    }

    if (!skip) {
      const raw = current.nodeValue || '';
      const match = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
      const trimmed = match ? match[2] : raw.trim();
      if (isTranslatableText(trimmed)) {
        nodes.push({
          node: current,
          leading: match ? match[1] : '',
          core: trimmed,
          trailing: match ? match[3] : '',
        });
      }
    }
    current = walker.nextNode();
  }

  return nodes;
}

/**
 * Translate repository description and sanitized README HTML into English while
 * preserving links, images, headings, and code blocks.
 */
export async function translateRepoContent({
  fullName,
  description,
  readmeHtml,
  signal,
}) {
  const cacheKey = `gh-pulse:tr:en:v1:${fullName}`;
  const cached = sessionStorage.getItem(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(readmeHtml || '', 'text/html');
  const root = doc.body;
  const textEntries = collectTranslatableNodes(root).slice(0, 120);

  const uniqueList = [];
  const indexMap = new Map();
  const registerText = (str) => {
    if (!isTranslatableText(str)) return -1;
    if (indexMap.has(str)) return indexMap.get(str);
    const idx = uniqueList.length;
    indexMap.set(str, idx);
    uniqueList.push(str);
    return idx;
  };

  const descIdx = registerText((description || '').trim());
  const nodeIndexes = textEntries.map((entry) => registerText(entry.core));

  if (uniqueList.length === 0) {
    return {
      description: description || '',
      readmeHtml: readmeHtml || '',
      detectedLang: null,
    };
  }

  const { translations, detectedLang } = await translateTextArray(uniqueList, signal);

  textEntries.forEach((entry, i) => {
    const tIdx = nodeIndexes[i];
    if (tIdx >= 0 && typeof translations[tIdx] === 'string') {
      entry.node.nodeValue = `${entry.leading}${translations[tIdx]}${entry.trailing}`;
    }
  });

  const translatedDescription =
    descIdx >= 0 && typeof translations[descIdx] === 'string'
      ? translations[descIdx]
      : description || '';

  const result = {
    description: translatedDescription,
    readmeHtml: root.innerHTML,
    detectedLang,
  };

  try {
    sessionStorage.setItem(cacheKey, JSON.stringify(result));
  } catch {
    // Ignore sessionStorage quota limits
  }

  return result;
}
