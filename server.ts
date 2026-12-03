import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_FORM_HOSTS = new Set(['docs.google.com', 'forms.gle']);
const ALLOWED_IMAGE_HOSTS = new Set([
  'lh3.googleusercontent.com',
  'lh4.googleusercontent.com',
  'lh5.googleusercontent.com',
  'lh6.googleusercontent.com',
  'lh7-us.googleusercontent.com',
  'lh7-rt.googleusercontent.com',
  'lh7-eu.googleusercontent.com',
  'lh7-ap.googleusercontent.com',
  'docs.google.com',
  'drive.google.com',
]);
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/avif',
]);
const MAX_PROXIED_IMAGE_BYTES = 8 * 1024 * 1024;

interface ParsedQuestion {
  id: string;
  entryId: string;
  text: string;
  description?: string;
  type: 'multiple_choice' | 'checkbox' | 'dropdown' | 'short_answer' | 'paragraph';
  options: string[];
  correctAnswer: number;
  points: number;
  required: boolean;
  imageUrl?: string;
}

interface ParsedIdentityFields {
  nameEntryId?: string;
  nisEntryId?: string;
  classEntryId?: string;
  tokenEntryId?: string;
}

function validateAllowedFormUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Format URL tidak valid. Masukkan tautan lengkap Google Form (diawali https://).');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('URL Google Form harus menggunakan protokol HTTPS.');
  }

  if (parsed.username || parsed.password || parsed.port) {
    throw new Error('URL Google Form tidak valid.');
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_FORM_HOSTS.has(host)) {
    throw new Error('Hanya tautan resmi Google Form (docs.google.com/forms atau forms.gle) yang didukung.');
  }

  if (host === 'docs.google.com' && !parsed.pathname.startsWith('/forms/')) {
    throw new Error('Tautan docs.google.com harus mengarah ke halaman Google Forms (/forms/...).');
  }

  return parsed;
}

function normalizeInitialFormUrl(parsed: URL): URL {
  const host = parsed.hostname.toLowerCase();
  if (host === 'docs.google.com') {
    const clean = new URL(parsed.toString());
    // Convert /edit to /viewform so public forms can be fetched
    if (clean.pathname.endsWith('/edit')) {
      clean.pathname = clean.pathname.replace(/\/edit$/, '/viewform');
    } else if (clean.pathname.endsWith('/formResponse')) {
      clean.pathname = clean.pathname.replace(/\/formResponse$/, '/viewform');
    }
    clean.searchParams.delete('embedded');
    return clean;
  }
  return parsed;
}

function isTrustedImageUrl(raw: string): boolean {
  try {
    if (!raw || raw.length > 2048) return false;
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    if (u.username || u.password || u.port) return false;
    const host = u.hostname.toLowerCase();
    return (
      ALLOWED_IMAGE_HOSTS.has(host) ||
      /^lh\d+(?:-[a-z0-9]+)?\.googleusercontent\.com$/.test(host)
    );
  } catch {
    return false;
  }
}

async function fetchGoogleFormHtml(startUrl: URL): Promise<{ html: string; finalUrl: URL }> {
  let currentUrl = normalizeInitialFormUrl(startUrl);
  const maxRedirects = 6;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const response = await fetch(currentUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error('Google Form mengembalikan pengalihan tanpa alamat tujuan.');
      }

      const nextUrl = new URL(location, currentUrl);
      if (nextUrl.hostname.toLowerCase() === 'accounts.google.com') {
        throw new Error(
          'Google Form ini memerlukan login akun Google. Buka Setelan Google Form -> Jawaban, lalu matikan "Batasi ke 1 jawaban" dan "Khusus pengguna organisasi" agar soal bisa diambil ke mode CBT (pembatasan 1x submit sudah ditangani otomatis oleh CBT ini).'
        );
      }

      currentUrl = validateAllowedFormUrl(nextUrl.toString());
      continue;
    }

    if (!response.ok) {
      if (response.status === 404) {
        throw new Error(
          'Google Form tidak ditemukan (404). Pastikan tautan Google Form asli sudah benar dan bukan link contoh.'
        );
      }
      if (response.status === 401 || response.status === 403) {
        throw new Error(
          'Akses ke Google Form ditolak. Pastikan formulir dapat diakses oleh siapa saja yang memiliki tautan.'
        );
      }
      throw new Error(`Gagal membuka Google Form (kode HTTP ${response.status}).`);
    }

    const html = await response.text();
    if (html.length > 5_000_000) {
      throw new Error('Ukuran halaman Google Form terlalu besar untuk diproses.');
    }

    return { html, finalUrl: currentUrl };
  }

  throw new Error('Terlalu banyak pengalihan saat membuka tautan Google Form.');
}

function extractBalancedJsonArray(html: string, marker: string): unknown {
  const markerIdx = html.indexOf(marker);
  if (markerIdx === -1) return null;

  const startIdx = html.indexOf('[', markerIdx + marker.length);
  if (startIdx === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIdx; i < html.length; i++) {
    const ch = html[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '[') {
      depth++;
    } else if (ch === ']') {
      depth--;
      if (depth === 0) {
        const jsonSlice = html.slice(startIdx, i + 1);
        return JSON.parse(jsonSlice);
      }
    }
  }

  return null;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#x3d;/gi, '=')
    .replace(/&#61;/g, '=')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function normalizeHeadingText(str: string): string {
  return decodeHtmlEntities(str.replace(/<[^>]+>/g, ' '))
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function isLikelyQuestionImageUrl(rawUrl: string): boolean {
  if (!isTrustedImageUrl(rawUrl)) return false;
  const lower = rawUrl.toLowerCase();
  // Exclude Google account profile avatars and tiny static icons
  if (lower.includes('googleusercontent.com/a/')) return false;
  if (lower.includes('gstatic.com')) return false;
  return true;
}

function findImageUrlInNode(node: unknown): string | undefined {
  if (typeof node === 'string') {
    if (node.startsWith('https://') && isLikelyQuestionImageUrl(node) && node.includes('googleusercontent.com')) {
      return node;
    }
    return undefined;
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findImageUrlInNode(child);
      if (found) return found;
    }
  }
  return undefined;
}

function extractImagesFromHtmlChunk(chunk: string): string[] {
  const results: string[] = [];
  const seen = new Set<string>();

  const imgTagRegex = /<img\b[^>]*>/gi;
  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = imgTagRegex.exec(chunk)) !== null) {
    const tag = tagMatch[0];
    const srcRegex = /\b(?:src|data-src)\s*=\s*(?:"([^"]+)"|'([^']+)')/gi;
    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = srcRegex.exec(tag)) !== null) {
      const candidate = decodeHtmlEntities((attrMatch[1] || attrMatch[2] || '').trim());
      if (candidate && isLikelyQuestionImageUrl(candidate) && !seen.has(candidate)) {
        seen.add(candidate);
        results.push(candidate);
      }
    }
  }

  return results;
}

interface ExtractedDomImages {
  byItemId: Map<number, string>;
  byTitle: Map<string, string>;
  standaloneImages: Array<{ title: string; url: string }>;
  orderedImages: string[];
}

function extractDomImageData(html: string): ExtractedDomImages {
  const byItemId = new Map<number, string>();
  const byTitle = new Map<string, string>();
  const standaloneImages: Array<{ title: string; url: string }> = [];
  const orderedImages: string[] = [];

  // 1. Parse each Google Form item wrapper (<div role="listitem" ...>)
  const listItemStarts: number[] = [];
  const listItemRegex = /role=["']listitem["']/gi;
  let liMatch: RegExpExecArray | null;
  while ((liMatch = listItemRegex.exec(html)) !== null) {
    listItemStarts.push(liMatch.index);
  }

  for (let i = 0; i < listItemStarts.length; i++) {
    const start = listItemStarts[i];
    const nextStart = i + 1 < listItemStarts.length ? listItemStarts[i + 1] : Math.min(html.length, start + 25000);
    const chunk = html.slice(start, nextStart);

    const imgs = extractImagesFromHtmlChunk(chunk);
    if (imgs.length === 0) continue;

    const primaryImg = imgs[0];
    orderedImages.push(primaryImg);

    const paramsMatch = chunk.match(/data-params="%\.@\.\[(\d+),/);
    const itemId = paramsMatch ? Number(paramsMatch[1]) : NaN;

    const headingMatch =
      chunk.match(/role="heading"[^>]*>([\s\S]{1,1200}?)<\/div>/i) ||
      chunk.match(/class="[^"]*M7eMe[^"]*"[^>]*>([\s\S]{1,800}?)<\/span>/i);
    const normTitle = headingMatch ? normalizeHeadingText(headingMatch[1]) : '';

    if (Number.isFinite(itemId)) {
      if (!byItemId.has(itemId)) byItemId.set(itemId, primaryImg);
      if (normTitle && !byTitle.has(normTitle)) byTitle.set(normTitle, primaryImg);
    } else {
      standaloneImages.push({ title: normTitle, url: primaryImg });
      if (normTitle && !byTitle.has(normTitle)) byTitle.set(normTitle, primaryImg);
    }
  }

  // 2. Fallback: scan around every data-params block (both slightly before & after)
  const dataParamsRegex = /data-params="%\.@\.\[(\d+),/g;
  let dpMatch: RegExpExecArray | null;
  while ((dpMatch = dataParamsRegex.exec(html)) !== null) {
    const itemId = Number(dpMatch[1]);
    if (!Number.isFinite(itemId) || byItemId.has(itemId)) continue;
    const windowStart = Math.max(0, dpMatch.index - 1200);
    const windowEnd = Math.min(html.length, dpMatch.index + 6500);
    const imgs = extractImagesFromHtmlChunk(html.slice(windowStart, windowEnd));
    if (imgs.length > 0) {
      byItemId.set(itemId, imgs[0]);
    }
  }

  return { byItemId, byTitle, standaloneImages, orderedImages };
}

function hasEmbeddedImageMetadata(rawItem: unknown[], itemType: number): boolean {
  if (itemType === 11) return true;
  const mediaSlot = rawItem[9];
  return Array.isArray(mediaSlot) && mediaSlot.length > 0 && mediaSlot[0] !== null && mediaSlot[0] !== undefined;
}

function detectIdentityKind(title: string, type: ParsedQuestion['type']): keyof ParsedIdentityFields | null {
  const normalized = title.trim().toLowerCase();
  if (type === 'checkbox' || type === 'paragraph') return null;

  if (
    /^(nama(\s+(lengkap|siswa|peserta))?|full\s*name|student\s*name)\s*[:*]?$/.test(normalized) ||
    (normalized.length <= 35 && /\bnama\s+(lengkap|siswa|peserta)\b/.test(normalized))
  ) {
    return 'nameEntryId';
  }
  if (
    /^(nis|nisn|nomor\s*induk(\s*siswa)?|no\.?\s*(induk|absen|peserta|ujian))\s*[:*]?$/.test(normalized) ||
    (normalized.length <= 35 && /\b(nis|nisn|nomor\s*induk|no\.?\s*absen)\b/.test(normalized))
  ) {
    return 'nisEntryId';
  }
  if (
    /^(kelas|rombel|class|kelas\s*\/\s*jurusan|kelas\s*siswa)\s*[:*]?$/.test(normalized) ||
    (normalized.length <= 30 && /\b(kelas|rombel)\b/.test(normalized) && !/\bsoal\b/.test(normalized))
  ) {
    return 'classEntryId';
  }
  if (
    /^(token(\s*ujian)?|kode\s*(token|akses|ujian)|password\s*ujian)\s*[:*]?$/.test(normalized)
  ) {
    return 'tokenEntryId';
  }

  return null;
}

function parseGoogleFormHtml(html: string, finalUrl: URL) {
  const rawData =
    extractBalancedJsonArray(html, 'var FB_PUBLIC_LOAD_DATA_ =') ??
    extractBalancedJsonArray(html, 'FB_PUBLIC_LOAD_DATA_=');

  if (!Array.isArray(rawData) || !Array.isArray(rawData[1])) {
    if (html.includes('accounts.google.com') || html.includes('ServiceLogin')) {
      throw new Error(
        'Google Form ini membutuhkan login akun Google. Nonaktifkan opsi "Batasi ke 1 jawaban" / "Khusus organisasi" di Setelan Google Form.'
      );
    }
    if (html.includes('no longer accepting responses') || html.includes('tidak lagi menerima tanggapan')) {
      throw new Error(
        'Google Form ini sedang ditutup (tidak menerima tanggapan). Aktifkan kembali "Menerima jawaban" di Google Form Anda.'
      );
    }
    throw new Error(
      'Data soal tidak ditemukan di halaman Google Form tersebut. Pastikan URL adalah tautan publik Google Form (/viewform atau forms.gle).'
    );
  }

  const formBody = rawData[1] as unknown[];
  const description = typeof formBody[0] === 'string' ? formBody[0] : '';
  const items = Array.isArray(formBody[1]) ? (formBody[1] as unknown[]) : [];
  const formTitleFromData =
    (typeof formBody[8] === 'string' && formBody[8].trim()) ||
    (typeof rawData[3] === 'string' && rawData[3].trim()) ||
    '';

  const ogTitleMatch = html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i);
  const title = formTitleFromData || (ogTitleMatch ? ogTitleMatch[1] : 'Ujian Google Form');

  // Extract formResponse action URL
  const actionMatch = html.match(/action="(https:\/\/docs\.google\.com\/forms\/d\/(?:e\/)?[a-zA-Z0-9_-]+\/formResponse)"/);
  const actionUrl = actionMatch
    ? actionMatch[1]
    : `${finalUrl.origin}${finalUrl.pathname.replace(/\/viewform.*$/, '/formResponse')}`;

  const embedUrlObj = new URL(finalUrl.toString());
  embedUrlObj.searchParams.set('embedded', 'true');
  const embedUrl = embedUrlObj.toString();

  const domImages = extractDomImageData(html);
  const usedImages = new Set<string>();
  let standaloneCursor = 0;
  let missingImageCount = 0;

  const allParsed: Array<{ question: ParsedQuestion; identityKind: keyof ParsedIdentityFields | null }> = [];
  let sectionCount = 0;
  let pendingStandaloneImage: string | undefined;

  for (const rawItem of items) {
    if (!Array.isArray(rawItem)) continue;

    const itemId = typeof rawItem[0] === 'number' ? rawItem[0] : 0;
    const itemTitle = typeof rawItem[1] === 'string' ? rawItem[1].trim() : '';
    const itemDesc = typeof rawItem[2] === 'string' ? rawItem[2].trim() : undefined;
    const itemType = typeof rawItem[3] === 'number' ? rawItem[3] : -1;
    const normTitle = normalizeHeadingText(itemTitle);

    // Section break
    if (itemType === 8) {
      sectionCount++;
      pendingStandaloneImage = undefined;
      continue;
    }

    // Standalone image block — attach to the immediately following question if applicable
    if (itemType === 11) {
      let foundStandalone =
        domImages.byItemId.get(itemId) ||
        (normTitle ? domImages.byTitle.get(normTitle) : undefined) ||
        findImageUrlInNode(rawItem);

      if (!foundStandalone && sectionCount === 0 && standaloneCursor < domImages.standaloneImages.length) {
        foundStandalone = domImages.standaloneImages[standaloneCursor].url;
        standaloneCursor++;
      }

      if (foundStandalone) {
        usedImages.add(foundStandalone);
        pendingStandaloneImage = foundStandalone;
      } else {
        missingImageCount++;
      }
      continue;
    }

    // Non-question blocks (title/description, video)
    if (itemType === 6 || itemType === 12) {
      continue;
    }

    const entryDefs = Array.isArray(rawItem[4]) ? (rawItem[4] as unknown[]) : [];
    const firstDef = Array.isArray(entryDefs[0]) ? (entryDefs[0] as unknown[]) : null;
    if (!firstDef || typeof firstDef[0] !== 'number') continue;

    const entryId = `entry.${firstDef[0]}`;
    const required = firstDef[2] === 1;
    const rawOptions = Array.isArray(firstDef[1]) ? (firstDef[1] as unknown[]) : [];

    let mappedType: ParsedQuestion['type'] | null = null;
    if (itemType === 2) mappedType = 'multiple_choice';
    else if (itemType === 3) mappedType = 'dropdown';
    else if (itemType === 4) mappedType = 'checkbox';
    else if (itemType === 0 || itemType === 5 || itemType === 9 || itemType === 10) mappedType = 'short_answer';
    else if (itemType === 1) mappedType = 'paragraph';

    if (!mappedType) continue;

    const options: string[] = [];
    for (const rawOpt of rawOptions) {
      if (Array.isArray(rawOpt) && typeof rawOpt[0] === 'string' && rawOpt[0].trim() !== '') {
        options.push(rawOpt[0].trim());
      }
    }

    const expectsImage = hasEmbeddedImageMetadata(rawItem, itemType);
    let directImg =
      domImages.byItemId.get(itemId) ||
      (normTitle ? domImages.byTitle.get(normTitle) : undefined) ||
      findImageUrlInNode(rawItem);

    if (!directImg && expectsImage && sectionCount === 0) {
      const nextUnused = domImages.orderedImages.find(url => !usedImages.has(url));
      if (nextUnused) {
        directImg = nextUnused;
      }
    }

    if (directImg) {
      usedImages.add(directImg);
    } else if (expectsImage) {
      missingImageCount++;
    }

    const imageUrl = directImg || pendingStandaloneImage;
    pendingStandaloneImage = undefined;

    const parsedQuestion: ParsedQuestion = {
      id: `gf-${firstDef[0]}`,
      entryId,
      text: itemTitle || `Pertanyaan (${entryId})`,
      description: itemDesc || undefined,
      type: mappedType,
      options,
      correctAnswer: -1, // Public Google Form hides answer key; Google Form Quiz grades automatically
      points: 10,
      required,
      imageUrl,
    };

    const identityKind = detectIdentityKind(parsedQuestion.text, mappedType);
    allParsed.push({ question: parsedQuestion, identityKind });
  }

  // Separate identity fields (Nama, NIS, Kelas, Token) ONLY if there are actual exam questions remaining
  const nonIdentityCount = allParsed.filter(x => x.identityKind === null).length;
  const identityFields: ParsedIdentityFields = {};
  const questions: ParsedQuestion[] = [];

  for (const item of allParsed) {
    if (item.identityKind && nonIdentityCount > 0 && !identityFields[item.identityKind]) {
      identityFields[item.identityKind] = item.question.entryId;
    } else {
      questions.push(item.question);
    }
  }

  if (questions.length === 0) {
    throw new Error(
      'Tidak ada butir soal yang berhasil dibaca dari Google Form ini. Pastikan formulir sudah memiliki pertanyaan pilihan ganda atau isian.'
    );
  }

  // Distribute default points evenly to 100
  const perQuestionPoints = Math.max(1, Math.round(100 / questions.length));
  questions.forEach(q => {
    q.points = perQuestionPoints;
  });

  const imageCount = questions.filter(q => Boolean(q.imageUrl)).length;
  const warnings: string[] = [];
  if (missingImageCount > 0) {
    warnings.push(
      sectionCount > 0
        ? `Ada ${missingImageCount} gambar soal yang berada di Bagian/Halaman berikutnya (Section 2+) pada Google Form sehingga tidak ikut terkirim pada halaman awal. Solusi: gabungkan semua soal ke dalam 1 Bagian (hapus pemisah Bagian) di Google Form lalu tarik ulang, atau unggah gambar langsung di tab Butir Soal.`
        : `Ada ${missingImageCount} gambar soal yang belum terbaca otomatis dari Google Form. Anda dapat menempelkan URL gambar atau mengunggah gambar secara manual pada tab Butir Soal.`
    );
  }

  return {
    title,
    description,
    embedUrl,
    actionUrl,
    sectionCount,
    identityFields,
    questions,
    imageCount,
    warnings,
  };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  // API: Fetch & parse questions from a public Google Form URL
  app.post('/api/google-form/fetch', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!rawUrl) {
        res.status(400).json({ error: 'URL Google Form wajib diisi.' });
        return;
      }

      const validatedUrl = validateAllowedFormUrl(rawUrl);
      const { html, finalUrl } = await fetchGoogleFormHtml(validatedUrl);
      const parsed = parseGoogleFormHtml(html, finalUrl);

      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal mengambil soal dari Google Form.';
      res.status(400).json({ error: message });
    }
  });

  // API: Submit student answers directly to Google Form (/formResponse) -> Google Sheets
  app.post('/api/google-form/submit', async (req: Request, res: Response) => {
    try {
      const actionUrl = typeof req.body?.actionUrl === 'string' ? req.body.actionUrl.trim() : '';
      const entries = req.body?.entries;

      const actionRegex = /^https:\/\/docs\.google\.com\/forms\/d\/(?:e\/)?[a-zA-Z0-9_-]+\/formResponse$/;
      if (!actionRegex.test(actionUrl)) {
        res.status(400).json({ error: 'URL formResponse Google Form tidak valid.' });
        return;
      }

      if (!entries || typeof entries !== 'object' || Array.isArray(entries)) {
        res.status(400).json({ error: 'Data jawaban tidak valid.' });
        return;
      }

      const params = new URLSearchParams();
      const allowedKeyRegex = /^(entry\.\d+(_sentinel)?|fvv|pageHistory|emailAddress)$/;

      for (const [key, value] of Object.entries(entries as Record<string, unknown>)) {
        if (!allowedKeyRegex.test(key)) continue;
        if (Array.isArray(value)) {
          for (const item of value) {
            if (typeof item === 'string') {
              params.append(key, item.slice(0, 5000));
            }
          }
        } else if (typeof value === 'string') {
          params.append(key, value.slice(0, 5000));
        }
      }

      const submitResp = await fetch(actionUrl, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        },
        body: params.toString(),
      });

      const ok = submitResp.status >= 200 && submitResp.status < 400;
      if (!ok) {
        res.status(502).json({
          submitted: false,
          error: `Google Form menolak kiriman jawaban (HTTP ${submitResp.status}). Pastikan tidak ada pertanyaan wajib terlewat atau batasan login Google.`,
        });
        return;
      }

      res.json({ submitted: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal mengirim jawaban ke Google Form.';
      res.status(500).json({ submitted: false, error: message });
    }
  });

  // API: Secure image proxy for Google Form question images (avoids browser 403 Referer blocks)
  app.get('/api/google-form/image', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.query?.url === 'string' ? req.query.url.trim() : '';
      if (!rawUrl || !isTrustedImageUrl(rawUrl)) {
        res.status(400).json({ error: 'URL gambar tidak diizinkan.' });
        return;
      }

      let currentUrl = rawUrl;
      let upstreamResp: globalThis.Response | null = null;

      for (let hop = 0; hop <= 3; hop++) {
        const resp = await fetch(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          signal: AbortSignal.timeout(15000),
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          },
        });

        if (resp.status >= 300 && resp.status < 400) {
          const loc = resp.headers.get('location');
          if (!loc) {
            res.status(502).json({ error: 'Pengalihan gambar tidak valid.' });
            return;
          }
          const resolved = new URL(loc, currentUrl).toString();
          if (!isTrustedImageUrl(resolved)) {
            res.status(403).json({ error: 'Tujuan pengalihan gambar tidak diizinkan.' });
            return;
          }
          currentUrl = resolved;
          continue;
        }

        upstreamResp = resp;
        break;
      }

      if (!upstreamResp || !upstreamResp.ok) {
        res.status(502).json({ error: 'Gagal memuat gambar dari Google Form.' });
        return;
      }

      const rawContentType = upstreamResp.headers.get('content-type') || 'image/jpeg';
      const contentType = rawContentType.split(';')[0].trim().toLowerCase();
      const finalContentType = ALLOWED_IMAGE_MIME_TYPES.has(contentType) ? contentType : 'image/jpeg';

      const declaredLength = Number(upstreamResp.headers.get('content-length') || '0');
      if (declaredLength > MAX_PROXIED_IMAGE_BYTES) {
        res.status(413).json({ error: 'Ukuran gambar terlalu besar.' });
        return;
      }

      const arrayBuf = await upstreamResp.arrayBuffer();
      if (arrayBuf.byteLength > MAX_PROXIED_IMAGE_BYTES) {
        res.status(413).json({ error: 'Ukuran gambar melebihi batas maksimal.' });
        return;
      }

      res.setHeader('Content-Type', finalContentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'");
      res.send(Buffer.from(arrayBuf));
    } catch {
      res.status(502).json({ error: 'Gagal memproses permintaan gambar.' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
