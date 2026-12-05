import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'crypto';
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
  submitOptions?: string[];
  correctAnswer: number;
  points: number;
  required: boolean;
  imageUrl?: string;
}

interface ParsedIdentityFields {
  nameEntryId?: string;
  nisEntryId?: string;
  classEntryId?: string;
  classOptions?: string[];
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

const MAX_INLINE_IMAGE_BYTES = 1_500_000;
const MAX_TOTAL_INLINE_BYTES = 6_500_000;
const MAX_SHEET_CSV_BYTES = 5 * 1024 * 1024;

function normalizeDriveImageUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:') return rawUrl.trim();
    const host = u.hostname.toLowerCase();
    if (host === 'drive.google.com') {
      const fileMatch = u.pathname.match(/^\/file\/d\/([a-zA-Z0-9_-]{10,120})(?:\/|$)/);
      const idParam = u.searchParams.get('id');
      const fileId = fileMatch?.[1] || (idParam && /^[a-zA-Z0-9_-]{10,120}$/.test(idParam) ? idParam : '');
      if (fileId) {
        return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1000`;
      }
    }
  } catch {
    // ignore invalid URL
  }
  return rawUrl.trim();
}

function detectImageMimeFromBytes(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // GIF: GIF87a or GIF89a
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) {
    return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }
  // BMP: BM
  if (buf[0] === 0x42 && buf[1] === 0x4d) {
    return 'image/bmp';
  }
  // AVIF: ....ftypavif or ....ftypavis
  const ftyp = buf.subarray(4, 12).toString('ascii');
  if (ftyp === 'ftypavif' || ftyp === 'ftypavis') {
    return 'image/avif';
  }
  return null;
}

async function downloadTrustedImage(
  rawUrl: string,
  maxBytes: number,
  cookieHeader?: string
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const normalized = normalizeDriveImageUrl(rawUrl);
  if (!isTrustedImageUrl(normalized)) return null;

  let currentUrl = normalized;
  let upstreamResp: globalThis.Response | null = null;

  for (let hop = 0; hop <= 4; hop++) {
    const headers: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      Referer: 'https://docs.google.com/',
    };
    if (cookieHeader) {
      headers.Cookie = cookieHeader;
    }

    const resp = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(12000),
      headers,
    });

    if (resp.status >= 300 && resp.status < 400) {
      const loc = resp.headers.get('location');
      if (!loc) return null;
      const resolved = new URL(loc, currentUrl).toString();
      if (!isTrustedImageUrl(resolved)) return null;
      currentUrl = resolved;
      continue;
    }

    upstreamResp = resp;
    break;
  }

  if (!upstreamResp || !upstreamResp.ok) return null;

  const declaredLength = Number(upstreamResp.headers.get('content-length') || '0');
  if (declaredLength > maxBytes) return null;

  const buf = Buffer.from(await upstreamResp.arrayBuffer());
  if (buf.byteLength === 0 || buf.byteLength > maxBytes) return null;

  const magicMime = detectImageMimeFromBytes(buf);
  const headerMime = (upstreamResp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();

  const resolvedMime =
    magicMime ||
    (ALLOWED_IMAGE_MIME_TYPES.has(headerMime) ? headerMime : null);

  if (!resolvedMime) return null;
  return { buffer: buf, mimeType: resolvedMime };
}

function extractGoogleSheetId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password || parsed.port) return null;
    if (parsed.hostname.toLowerCase() !== 'docs.google.com') return null;
    const match = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,120})(?:\/|$)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (csvText[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function normalizeIdentifier(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function isNisHeader(header: string): boolean {
  const h = normalizeIdentifier(header);
  return /\b(nis|nisn|nomor\s*(induk|ujian|peserta|absen)|no\.?\s*(induk|absen|peserta|ujian))\b/.test(h);
}

async function fetchGoogleSheetCsv(sheetId: string): Promise<{ ok: boolean; status: number; csv?: string; reason?: string }> {
  let currentUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv`;
  const allowedSheetHosts = new Set(['docs.google.com']);

  for (let hop = 0; hop <= 4; hop++) {
    const resp = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(12000),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.8',
      },
    });

    if (resp.status >= 300 && resp.status < 400) {
      const loc = resp.headers.get('location');
      if (!loc) return { ok: false, status: resp.status, reason: 'Pengalihan Google Sheets tidak valid.' };
      const next = new URL(loc, currentUrl);
      const nextHost = next.hostname.toLowerCase();
      if (nextHost === 'accounts.google.com') {
        return {
          ok: false,
          status: 401,
          reason:
            'Google Sheets masih bersifat privat. Buka Google Sheets -> Bagikan -> Akses umum -> pilih "Siapa saja yang memiliki link" (Pelihat).',
        };
      }
      if (
        next.protocol !== 'https:' ||
        next.username ||
        next.password ||
        next.port ||
        (!allowedSheetHosts.has(nextHost) && !nextHost.endsWith('.googleusercontent.com'))
      ) {
        return { ok: false, status: 403, reason: 'Tujuan pengalihan Google Sheets tidak diizinkan.' };
      }
      currentUrl = next.toString();
      continue;
    }

    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status,
        reason:
          resp.status === 401 || resp.status === 403
            ? 'Google Sheets belum diatur ke akses "Siapa saja yang memiliki link (Pelihat)".'
            : `Gagal membaca Google Sheets (HTTP ${resp.status}).`,
      };
    }

    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    const text = await resp.text();
    if (text.length > MAX_SHEET_CSV_BYTES) {
      return { ok: false, status: 413, reason: 'Ukuran Google Sheets terlalu besar.' };
    }
    if (ct.includes('text/html') || text.trimStart().startsWith('<!DOCTYPE') || text.trimStart().startsWith('<html')) {
      return {
        ok: false,
        status: 401,
        reason:
          'Google Sheets memerlukan login Google. Ubah akses Bagikan menjadi "Siapa saja yang memiliki link -> Pelihat".',
      };
    }

    return { ok: true, status: 200, csv: text };
  }

  return { ok: false, status: 502, reason: 'Terlalu banyak pengalihan saat membaca Google Sheets.' };
}

async function fetchGoogleFormHtml(startUrl: URL): Promise<{ html: string; finalUrl: URL; cookies: string }> {
  let currentUrl = normalizeInitialFormUrl(startUrl);
  const maxRedirects = 6;
  const collectedCookies: string[] = [];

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

    const headersWithSetCookie = response.headers as Headers & { getSetCookie?: () => string[] };
    const rawSetCookies = headersWithSetCookie.getSetCookie
      ? headersWithSetCookie.getSetCookie()
      : response.headers.get('set-cookie')
      ? [response.headers.get('set-cookie') as string]
      : [];
    for (const sc of rawSetCookies) {
      const pair = sc.split(';')[0]?.trim();
      if (pair) collectedCookies.push(pair);
    }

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

    return { html, finalUrl: currentUrl, cookies: collectedCookies.join('; ') };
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
    /^(nis|nisn|nomor\s*(induk(\s*siswa)?|ujian|peserta)|no\.?\s*(induk|absen|peserta|ujian))\s*[:*]?$/.test(normalized) ||
    (normalized.length <= 35 && /\b(nis|nisn|nomor\s*(induk|ujian|peserta)|no\.?\s*(absen|ujian|peserta))\b/.test(normalized))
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

  const fbzxMatch = html.match(/name="fbzx"\s+value="(-?\d+)"/i);
  const fbzx = fbzxMatch ? fbzxMatch[1] : undefined;
  const collectsEmail = /<input[^>]+name="emailAddress"/i.test(html);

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
    const submitOptions: string[] = [];
    for (const rawOpt of rawOptions) {
      if (Array.isArray(rawOpt) && typeof rawOpt[0] === 'string' && rawOpt[0].trim() !== '') {
        options.push(rawOpt[0].trim());
        submitOptions.push(rawOpt[0]);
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
      submitOptions: submitOptions.length > 0 ? submitOptions : undefined,
      correctAnswer: -1, // Public Google Form hides answer key; Google Form Quiz grades automatically
      points: 10,
      required,
      imageUrl,
    };

    const identityKind = detectIdentityKind(parsedQuestion.text, mappedType);
    allParsed.push({ question: parsedQuestion, identityKind });
  }

  // Separate identity fields (Nama, Nomor Ujian/NIS, Kelas, Token) ONLY if there are actual exam questions remaining
  const nonIdentityCount = allParsed.filter(x => x.identityKind === null).length;
  const identityFields: ParsedIdentityFields = {};
  const questions: ParsedQuestion[] = [];

  for (const item of allParsed) {
    if (item.identityKind && nonIdentityCount > 0 && !identityFields[item.identityKind]) {
      if (item.identityKind === 'classEntryId' && item.question.submitOptions && item.question.submitOptions.length > 0) {
        identityFields.classOptions = item.question.submitOptions;
      }
      if (item.identityKind !== 'classOptions') {
        identityFields[item.identityKind] = item.question.entryId;
      }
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
  if (collectsEmail) {
    warnings.push(
      'Google Form ini mengaktifkan "Kumpulkan alamat email (Input responden)". Kolom Email siswa akan otomatis ditampilkan pada halaman login ujian.'
    );
  }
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
    fbzx,
    collectsEmail,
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

  // API: Fetch & parse questions from a public Google Form URL + embed images as Base64 for Blogspot reliability
  app.post('/api/google-form/fetch', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!rawUrl) {
        res.status(400).json({ error: 'URL Google Form wajib diisi.' });
        return;
      }

      const validatedUrl = validateAllowedFormUrl(rawUrl);
      const { html, finalUrl, cookies } = await fetchGoogleFormHtml(validatedUrl);
      const parsed = parseGoogleFormHtml(html, finalUrl);

      // Download extracted Google Form images on the server right now and inline as Base64 Data URIs
      // so images NEVER expire or fail with HTTP 403 on Blogspot!
      let totalInlinedBytes = 0;
      let inlinedImageCount = 0;
      let failedInlineCount = 0;

      for (const q of parsed.questions) {
        if (!q.imageUrl || !q.imageUrl.startsWith('https://')) continue;
        if (totalInlinedBytes >= MAX_TOTAL_INLINE_BYTES) {
          failedInlineCount++;
          continue;
        }
        try {
          const remainingBudget = Math.min(MAX_INLINE_IMAGE_BYTES, MAX_TOTAL_INLINE_BYTES - totalInlinedBytes);
          const downloaded = await downloadTrustedImage(q.imageUrl, remainingBudget, cookies);
          if (downloaded) {
            q.imageUrl = `data:${downloaded.mimeType};base64,${downloaded.buffer.toString('base64')}`;
            totalInlinedBytes += downloaded.buffer.byteLength;
            inlinedImageCount++;
          } else {
            failedInlineCount++;
          }
        } catch {
          failedInlineCount++;
        }
      }

      if (failedInlineCount > 0) {
        parsed.warnings.push(
          `${failedInlineCount} gambar soal tidak dapat disematkan otomatis (mungkin berukuran besar atau dilindungi sesi Google). Anda bisa mengunggah gambar tersebut secara manual lewat tombol "Unggah Gambar" di tab Butir Soal agar pasti tampil di Blogspot.`
        );
      }

      res.json({
        ...parsed,
        inlinedImageCount,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal mengambil soal dari Google Form.';
      res.status(400).json({ error: message });
    }
  });

  // API: Convert a trusted Google/Drive image URL into an embedded Base64 Data URI for Blogspot
  app.post('/api/google-form/inline-image', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!rawUrl) {
        res.status(400).json({ error: 'URL gambar wajib diisi.' });
        return;
      }

      const downloaded = await downloadTrustedImage(rawUrl, MAX_INLINE_IMAGE_BYTES);
      if (!downloaded) {
        res.status(400).json({
          error:
            'Gambar tidak dapat diunduh dari URL tersebut. Pastikan URL berasal dari Google Form/Google Drive publik (maksimal 1,5 MB) atau gunakan tombol Unggah Gambar.',
        });
        return;
      }

      res.json({
        dataUri: `data:${downloaded.mimeType};base64,${downloaded.buffer.toString('base64')}`,
        bytes: downloaded.buffer.byteLength,
      });
    } catch {
      res.status(502).json({ error: 'Gagal menyematkan gambar.' });
    }
  });

  // API: Check if a student NIS is already recorded in Google Sheets (prevents taking exam more than 1x)
  app.post('/api/google-sheet/check-submission', async (req: Request, res: Response) => {
    try {
      const sheetUrl = typeof req.body?.sheetUrl === 'string' ? req.body.sheetUrl.trim() : '';
      const rawNis = typeof req.body?.nis === 'string' ? req.body.nis.trim() : '';

      const sheetId = extractGoogleSheetId(sheetUrl);
      if (!sheetId) {
        res.json({
          checked: false,
          accessible: false,
          alreadySubmitted: false,
          rowCount: 0,
          message: 'URL Google Sheets belum diisi dengan tautan Google Sheets asli.',
        });
        return;
      }

      const fetched = await fetchGoogleSheetCsv(sheetId);
      if (!fetched.ok || fetched.csv === undefined) {
        res.json({
          checked: false,
          accessible: false,
          alreadySubmitted: false,
          rowCount: 0,
          message: fetched.reason || 'Google Sheets tidak dapat diakses.',
        });
        return;
      }

      const rows = parseCsvRows(fetched.csv).filter(r => r.some(cell => cell.trim() !== ''));
      const headers = rows[0] || [];
      const dataRows = rows.slice(1);
      const nisColIndices: number[] = [];
      headers.forEach((h, idx) => {
        if (isNisHeader(h)) nisColIndices.push(idx);
      });

      if (!rawNis) {
        res.json({
          checked: true,
          accessible: true,
          alreadySubmitted: false,
          rowCount: dataRows.length,
          nisColumnDetected: nisColIndices.length > 0,
          message:
            nisColIndices.length > 0
              ? `Google Sheets terhubung (${dataRows.length} data jawaban tercatat, kolom Nomor Ujian terdeteksi). Proteksi 1x ujian aktif lintas perangkat!`
              : `Google Sheets terhubung (${dataRows.length} data jawaban tercatat). Sistem akan memindai Nomor Ujian di seluruh kolom jawaban.`,
        });
        return;
      }

      const targetNis = normalizeIdentifier(rawNis);
      const targetNumeric = /^\d+$/.test(targetNis) ? targetNis.replace(/^0+/, '') || '0' : null;
      let alreadySubmitted = false;

      for (const row of dataRows) {
        const colsToCheck = nisColIndices.length > 0 ? nisColIndices : row.map((_, idx) => idx).slice(1);
        for (const colIdx of colsToCheck) {
          const cellVal = normalizeIdentifier(row[colIdx] || '');
          if (!cellVal) continue;
          if (cellVal === targetNis) {
            alreadySubmitted = true;
            break;
          }
          if (targetNumeric && /^\d+$/.test(cellVal) && (cellVal.replace(/^0+/, '') || '0') === targetNumeric) {
            alreadySubmitted = true;
            break;
          }
        }
        if (alreadySubmitted) break;
      }

      res.json({
        checked: true,
        accessible: true,
        alreadySubmitted,
        rowCount: dataRows.length,
        message: alreadySubmitted
          ? `Nomor Ujian ${rawNis} sudah tercatat di Google Sheets / Google Form. Siswa hanya dapat mengikuti ujian 1 (satu) kali.`
          : 'Nomor Ujian belum tercatat di Google Sheets.',
      });
    } catch {
      res.status(502).json({
        checked: false,
        accessible: false,
        alreadySubmitted: false,
        rowCount: 0,
        message: 'Gagal memeriksa data Google Sheets.',
      });
    }
  });

  // Helpers for validating & parsing Google Form submission responses
  const decodeHtmlAttr = (raw: string): string =>
    raw
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');

  const extractLiveHiddenFields = (html: string): { fbzx?: string; partialResponse?: string; pageHistory?: string; isClosed: boolean; hasRecaptcha: boolean } => {
    const fbzxMatch =
      html.match(/<input[^>]+name="fbzx"[^>]+value="([^"]+)"/i) ||
      html.match(/<input[^>]+value="([^"]+)"[^>]+name="fbzx"/i);
    const partialMatch =
      html.match(/<input[^>]+name="partialResponse"[^>]+value="([^"]+)"/i) ||
      html.match(/<input[^>]+value="([^"]+)"[^>]+name="partialResponse"/i);
    const pageHistoryMatch =
      html.match(/<input[^>]+name="pageHistory"[^>]+value="([^"]+)"/i) ||
      html.match(/<input[^>]+value="([^"]+)"[^>]+name="pageHistory"/i);
    const isClosed = /closedform|tidak lagi menerima (tanggapan|jawaban)|no longer accepting responses/i.test(html);
    const hasRecaptcha = /g-recaptcha|recaptcha\/api\.js/i.test(html);
    return {
      fbzx: fbzxMatch ? decodeHtmlAttr(fbzxMatch[1]) : undefined,
      partialResponse: partialMatch ? decodeHtmlAttr(partialMatch[1]) : undefined,
      pageHistory: pageHistoryMatch ? decodeHtmlAttr(pageHistoryMatch[1]) : undefined,
      isClosed,
      hasRecaptcha,
    };
  };

  const isGoogleFormConfirmedHtml = (status: number, html: string): boolean => {
    if (status !== 200) return false;
    // Explicit confirmation screen markers used by Google Forms (Indonesian & English)
    if (
      /freebirdFormviewerViewResponseConfirmationMessage|vHW8K|Tanggapan Anda telah direkam|Jawaban Anda telah direkam|Your response has been recorded|Kirim tanggapan lain|Submit another response|Lihat skor|View score/i.test(
        html
      )
    ) {
      return true;
    }
    // If Google returned a 200 page that still contains the unsubmitted form with validation errors, it did NOT save
    const stillHasFormTag = /<form[^>]+action="https:\/\/docs\.google\.com\/forms\/[^"]*\/formResponse"/i.test(html);
    if (stillHasFormTag) return false;
    return true;
  };

  const diagnoseGoogleFormError = (status: number, locationHeader: string, html: string): string => {
    if (status >= 300 && status < 400 && /accounts\.google\.com|ServiceLogin/i.test(locationHeader)) {
      return 'Google Form mewajibkan login akun Google (opsi "Batasi ke 1 jawaban" atau "Khusus organisasi" aktif). Matikan opsi tersebut di Setelan Google Form agar jawaban siswa tersimpan.';
    }
    if (/closedform|tidak lagi menerima (tanggapan|jawaban)|no longer accepting responses/i.test(html)) {
      return 'Google Form sedang ditutup (opsi "Menerima jawaban" dalam keadaan mati). Aktifkan kembali di tab Jawaban pada Google Form.';
    }
    if (/g-recaptcha|recaptcha/i.test(html)) {
      return 'Google Form meminta verifikasi CAPTCHA (biasanya karena opsi "Kirim salinan jawaban ke responden" aktif). Matikan opsi tersebut di Setelan Google Form atau gunakan Web App Google Apps Script untuk simpan langsung ke Google Sheets.';
    }
    if (/Pertanyaan ini wajib diisi|This is a required question|Wajib diisi/i.test(html)) {
      return 'Google Form menolak jawaban karena masih ada pertanyaan wajib (bertanda *) yang kosong atau belum terpetakan. Pastikan seluruh soal wajib sudah dijawab dan tarik ulang Google Form di Dashboard Guru.';
    }
    if (/emailAddress|alamat email yang valid|valid email/i.test(html)) {
      return 'Google Form mewajibkan alamat email responden yang valid. Tarik ulang Google Form di Dashboard Guru agar kolom email aktif, atau matikan opsi "Kumpulkan alamat email" di Setelan Google Form.';
    }
    if (status === 400) {
      return 'Google Form menolak kiriman (HTTP 400). Penyebab paling sering: ada soal wajib (*) di Google Form yang masih kosong, opsi jawaban tidak cocok persis dengan Google Form, atau validasi isian tidak terpenuhi. Anda juga dapat mengaktifkan Web App Google Apps Script agar hasil ujian pasti tersimpan langsung ke Google Sheets.';
    }
    return `Google Form belum menerima kiriman jawaban (HTTP ${status}). Pastikan formulir terbuka untuk publik (tanpa login Google) dan semua soal wajib terisi.`;
  };

  // API: Read-only readiness check for Google Form submission (creates ZERO responses)
  app.post('/api/google-form/check-ready', async (req: Request, res: Response) => {
    try {
      const rawUrl =
        typeof req.body?.actionUrl === 'string' && req.body.actionUrl.trim()
          ? req.body.actionUrl.trim().replace(/\/formResponse$/, '/viewform')
          : typeof req.body?.url === 'string'
          ? req.body.url.trim()
          : '';
      if (!rawUrl) {
        res.status(400).json({ ok: false, message: 'URL Google Form belum diisi.' });
        return;
      }

      const validatedUrl = validateAllowedFormUrl(rawUrl);
      const { html, finalUrl } = await fetchGoogleFormHtml(validatedUrl);
      const live = extractLiveHiddenFields(html);

      if (live.isClosed) {
        res.json({
          ok: false,
          message: 'Google Form sedang DITUTUP (tidak menerima jawaban). Buka Google Form → tab Jawaban → aktifkan "Menerima jawaban".',
        });
        return;
      }

      const parsed = parseGoogleFormHtml(html, finalUrl);
      const requiredCount = parsed.questions.filter(q => q.required).length;
      const issues: string[] = [];

      if (live.hasRecaptcha) {
        issues.push('Terdeteksi CAPTCHA/verifikasi (matikan "Kirim salinan jawaban" di Setelan Google Form).');
      }
      if (parsed.collectsEmail) {
        issues.push('Formulir meminta Email responden (pastikan tarik ulang soal agar kolom email tampil di login siswa).');
      }
      if (parsed.sectionCount > 0) {
        issues.push(`Formulir memiliki ${parsed.sectionCount + 1} bagian/halaman — disarankan gabungkan jadi 1 bagian agar pengiriman paling stabil.`);
      }

      res.json({
        ok: !live.hasRecaptcha,
        actionUrl: parsed.actionUrl,
        questionCount: parsed.questions.length,
        requiredCount,
        collectsEmail: parsed.collectsEmail,
        sectionCount: parsed.sectionCount,
        hasRecaptcha: live.hasRecaptcha,
        identityFields: parsed.identityFields,
        message:
          issues.length === 0
            ? `Google Form SIAP menerima jawaban publik! (${parsed.questions.length} soal, ${requiredCount} wajib diisi, tanpa pembatasan login).`
            : `Google Form dapat diakses publik (${parsed.questions.length} soal, ${requiredCount} wajib), dengan catatan: ${issues.join(' ')}`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memeriksa kesiapan Google Form.';
      res.json({ ok: false, message });
    }
  });

  // API: Submit student answers directly to Google Form (/formResponse) -> Google Sheets
  app.post('/api/google-form/submit', async (req: Request, res: Response) => {
    try {
      const actionUrl = typeof req.body?.actionUrl === 'string' ? req.body.actionUrl.trim() : '';
      const entries = req.body?.entries;

      const actionRegex = /^https:\/\/docs\.google\.com\/forms\/d\/(?:e\/)?[a-zA-Z0-9_-]+\/formResponse$/;
      if (!actionRegex.test(actionUrl)) {
        res.status(400).json({ submitted: false, error: 'URL formResponse Google Form tidak valid.' });
        return;
      }

      if (!entries || typeof entries !== 'object' || Array.isArray(entries)) {
        res.status(400).json({ submitted: false, error: 'Data jawaban tidak valid.' });
        return;
      }

      const rawEntries = entries as Record<string, unknown>;
      const entryOnlyRegex = /^entry\.\d+$/;
      const sentinelRegex = /^entry\.\d+_sentinel$/;
      const viewformUrl = actionUrl.replace(/\/formResponse$/, '/viewform');

      // Step 1: Fetch a fresh live session (cookies + fresh fbzx + fresh partialResponse) right before POST
      let liveCookies = '';
      let liveMeta: ReturnType<typeof extractLiveHiddenFields> | null = null;
      try {
        const fetchedLive = await fetchGoogleFormHtml(validateAllowedFormUrl(viewformUrl));
        liveCookies = fetchedLive.cookies;
        liveMeta = extractLiveHiddenFields(fetchedLive.html);
        if (liveMeta.isClosed) {
          res.status(502).json({
            submitted: false,
            error: 'Google Form sedang ditutup (tidak menerima jawaban). Aktifkan kembali "Menerima jawaban" di Google Form.',
          });
          return;
        }
      } catch (liveErr) {
        const liveMsg = liveErr instanceof Error ? liveErr.message : '';
        if (/login|organisasi|publik/i.test(liveMsg)) {
          res.status(502).json({
            submitted: false,
            error:
              'Google Form mewajibkan login akun Google (opsi "Batasi ke 1 jawaban" atau "Khusus organisasi" aktif). Matikan opsi tersebut di Setelan Google Form agar jawaban siswa tersimpan.',
          });
          return;
        }
      }

      const appendEntryFields = (params: URLSearchParams, includeSentinels: boolean) => {
        for (const [key, value] of Object.entries(rawEntries)) {
          const isEntry = entryOnlyRegex.test(key);
          const isSentinel = includeSentinels && sentinelRegex.test(key);
          if (!isEntry && !isSentinel && key !== 'emailAddress') continue;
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
      };

      const pageHistoryVal =
        typeof rawEntries.pageHistory === 'string' && /^\d+(?:,\d+)*$/.test(rawEntries.pageHistory)
          ? rawEntries.pageHistory
          : liveMeta?.pageHistory || '0';

      // Strategy 1: Full browser-matched POST with live session cookies + fresh fbzx + fresh partialResponse
      const fullParams = new URLSearchParams();
      appendEntryFields(fullParams, true);
      fullParams.set('fvv', '1');
      fullParams.set('pageHistory', pageHistoryVal);
      fullParams.set('submissionTimestamp', '-1');
      if (liveMeta?.fbzx) {
        fullParams.set('fbzx', liveMeta.fbzx);
        fullParams.set('partialResponse', liveMeta.partialResponse || JSON.stringify([null, null, liveMeta.fbzx]));
      }

      const postToGoogle = async (bodyParams: URLSearchParams, useCookies: boolean) => {
        const headers: Record<string, string> = {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Referer: viewformUrl,
          Origin: 'https://docs.google.com',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        };
        if (useCookies && liveCookies) {
          headers.Cookie = liveCookies;
        }
        const resp = await fetch(actionUrl, {
          method: 'POST',
          redirect: 'manual',
          signal: AbortSignal.timeout(15000),
          headers,
          body: bodyParams.toString(),
        });
        const loc = resp.headers.get('location') || '';
        const text = await resp.text().catch(() => '');
        return { status: resp.status, loc, text };
      };

      let attempt = await postToGoogle(fullParams, true);
      if (isGoogleFormConfirmedHtml(attempt.status, attempt.text)) {
        res.json({ submitted: true });
        return;
      }

      // Strategy 2: Clean minimal fallback POST (only entry.*, emailAddress, fvv, pageHistory, submit=Submit)
      const isLoginRedirect =
        attempt.status >= 300 && attempt.status < 400 && /accounts\.google\.com|ServiceLogin/i.test(attempt.loc);
      if (!isLoginRedirect) {
        const minimalParams = new URLSearchParams();
        appendEntryFields(minimalParams, false);
        minimalParams.set('fvv', '1');
        if (pageHistoryVal && pageHistoryVal !== '0') {
          minimalParams.set('pageHistory', pageHistoryVal);
        }
        minimalParams.set('submit', 'Submit');

        const fallbackAttempt = await postToGoogle(minimalParams, false);
        if (isGoogleFormConfirmedHtml(fallbackAttempt.status, fallbackAttempt.text)) {
          res.json({ submitted: true });
          return;
        }
        attempt = fallbackAttempt;
      }

      res.status(502).json({
        submitted: false,
        error: diagnoseGoogleFormError(attempt.status, attempt.loc, attempt.text),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal mengirim jawaban ke Google Form.';
      res.status(500).json({ submitted: false, error: message });
    }
  });

  // Strict SSRF-safe validator for Google Apps Script Web App URLs
  const validateAppsScriptWebhookUrl = (rawUrl: string): URL => {
    const trimmed = rawUrl.trim();
    const parsed = new URL(trimmed);
    if (
      parsed.protocol !== 'https:' ||
      parsed.username ||
      parsed.password ||
      parsed.port ||
      parsed.hostname.toLowerCase() !== 'script.google.com' ||
      !/^\/macros\/s\/[a-zA-Z0-9_-]{15,180}\/exec$/.test(parsed.pathname)
    ) {
      throw new Error(
        'URL Web App Google Apps Script tidak valid. Harus berformat https://script.google.com/macros/s/.../exec'
      );
    }
    return parsed;
  };

  const fetchAppsScriptSafely = async (
    startUrl: URL,
    method: 'GET' | 'POST',
    body?: string
  ): Promise<{ ok: boolean; status: number; text: string; loginRequired?: boolean }> => {
    let currentUrl = startUrl;
    let currentMethod: 'GET' | 'POST' = method;
    let currentBody = body;

    for (let hop = 0; hop <= 5; hop++) {
      const resp = await fetch(currentUrl.toString(), {
        method: currentMethod,
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          ...(currentMethod === 'POST'
            ? { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' }
            : {}),
        },
        body: currentMethod === 'POST' ? currentBody : undefined,
      });

      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        if (!loc) return { ok: false, status: resp.status, text: '' };
        const next = new URL(loc, currentUrl);
        const host = next.hostname.toLowerCase();
        if (host === 'accounts.google.com') {
          return { ok: false, status: 401, text: '', loginRequired: true };
        }
        if (
          next.protocol !== 'https:' ||
          next.username ||
          next.password ||
          next.port ||
          (host !== 'script.google.com' && host !== 'script.googleusercontent.com')
        ) {
          return { ok: false, status: 403, text: 'Redirect tidak diizinkan.' };
        }
        currentUrl = next;
        // Google Apps Script 302 redirects POST -> GET to script.googleusercontent.com/macros/echo
        currentMethod = 'GET';
        currentBody = undefined;
        continue;
      }

      const text = await resp.text().catch(() => '');
      return { ok: resp.ok, status: resp.status, text };
    }

    return { ok: false, status: 502, text: 'Terlalu banyak pengalihan.' };
  };

  // API: Test connectivity to Google Apps Script Web App (read-only GET ping)
  app.post('/api/google-sheet/test-webhook', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.body?.webhookUrl === 'string' ? req.body.webhookUrl.trim() : '';
      const validUrl = validateAppsScriptWebhookUrl(rawUrl);
      validUrl.searchParams.set('ping', '1');
      const result = await fetchAppsScriptSafely(validUrl, 'GET');

      if (result.loginRequired) {
        res.json({
          ok: false,
          message:
            'Web App Apps Script masih meminta login Google. Deploy ulang Apps Script dan pastikan "Yang memiliki akses" diatur ke "Siapa saja (Anyone)".',
        });
        return;
      }

      if (!result.ok) {
        res.json({
          ok: false,
          message: `Apps Script mengembalikan HTTP ${result.status}. Pastikan kode sudah di-Deploy sebagai Aplikasi Web (akses: Siapa saja).`,
        });
        return;
      }

      let sheetName = '';
      try {
        const parsed = JSON.parse(result.text);
        if (parsed && typeof parsed.sheetName === 'string') sheetName = parsed.sheetName;
      } catch {
        // non-JSON 200 response is still reachable
      }

      res.json({
        ok: true,
        message: sheetName
          ? `Terhubung ke Google Sheets "${sheetName}" via Apps Script! Pengiriman langsung ke Google Sheets siap digunakan.`
          : 'Web App Google Apps Script aktif dan dapat diakses publik! Pengiriman langsung ke Google Sheets siap digunakan.',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memeriksa URL Web App Apps Script.';
      res.json({ ok: false, message });
    }
  });

  // API: Submit complete exam result directly to Google Sheets via Google Apps Script Web App
  app.post('/api/google-sheet/submit-webhook', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.body?.webhookUrl === 'string' ? req.body.webhookUrl.trim() : '';
      const payload = req.body?.payload;
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        res.status(400).json({ submitted: false, error: 'Payload hasil ujian tidak valid.' });
        return;
      }

      const validUrl = validateAppsScriptWebhookUrl(rawUrl);
      const formParams = new URLSearchParams();
      formParams.set('payload', JSON.stringify(payload).slice(0, 100000));

      const result = await fetchAppsScriptSafely(validUrl, 'POST', formParams.toString());
      if (result.loginRequired) {
        res.status(502).json({
          submitted: false,
          error:
            'Web App Apps Script meminta login Google. Ubah akses Deploy menjadi "Siapa saja (Anyone)".',
        });
        return;
      }
      if (!result.ok) {
        res.status(502).json({
          submitted: false,
          error: `Gagal menyimpan ke Google Sheets via Apps Script (HTTP ${result.status}).`,
        });
        return;
      }

      try {
        const json = JSON.parse(result.text);
        if (json && json.ok === false) {
          res.status(502).json({
            submitted: false,
            error: typeof json.error === 'string' ? json.error : 'Apps Script melaporkan kegagalan penyimpanan.',
          });
          return;
        }
      } catch {
        // plain text 200 OK is accepted
      }

      res.json({ submitted: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal mengirim hasil ke Google Sheets.';
      res.status(500).json({ submitted: false, error: message });
    }
  });

  // API: Secure image proxy for Google Form question images (avoids browser 403 Referer blocks)
  app.get('/api/google-form/image', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.query?.url === 'string' ? req.query.url.trim() : '';
      if (!rawUrl) {
        res.status(400).json({ error: 'URL gambar tidak diizinkan.' });
        return;
      }

      const normalized = normalizeDriveImageUrl(rawUrl);
      if (!isTrustedImageUrl(normalized)) {
        res.status(400).json({ error: 'URL gambar tidak diizinkan.' });
        return;
      }

      const downloaded = await downloadTrustedImage(normalized, MAX_PROXIED_IMAGE_BYTES);
      if (!downloaded) {
        res.status(502).json({ error: 'Gagal memuat gambar dari Google Form.' });
        return;
      }

      res.setHeader('Content-Type', downloaded.mimeType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'");
      res.send(downloaded.buffer);
    } catch {
      res.status(502).json({ error: 'Gagal memproses permintaan gambar.' });
    }
  });

  // In-memory store for real-time tab-violation approval requests (bounded FIFO)
  interface StoredViolationRequest {
    id: string;
    examId: string;
    examTitle: string;
    studentName: string;
    studentId: string;
    studentClass: string;
    violations: number;
    maxViolations: number;
    answeredCount: number;
    totalQuestions: number;
    status: 'pending' | 'approved' | 'rejected';
    createdAt: string;
    decidedAt?: string;
    teacherNote?: string;
  }

  const MAX_VIOLATION_REQUESTS = 500;
  const violationRequests = new Map<string, StoredViolationRequest>();

  function sanitizeShortText(val: unknown, maxLen: number): string {
    return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
  }

  function sanitizeBoundedInt(val: unknown, min: number, max: number, fallback: number): number {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  // API: Student creates a violation unlock approval request when reaching tab-switch limit
  app.post('/api/violation-requests', (req: Request, res: Response) => {
    const examId = sanitizeShortText(req.body?.examId, 100);
    const examTitle = sanitizeShortText(req.body?.examTitle, 200);
    const studentName = sanitizeShortText(req.body?.studentName, 120);
    const studentId = sanitizeShortText(req.body?.studentId, 60);
    const studentClass = sanitizeShortText(req.body?.studentClass, 60);

    if (!examId || !studentName || !studentId) {
      res.status(400).json({ error: 'Data permintaan persetujuan tidak lengkap.' });
      return;
    }

    const violations = sanitizeBoundedInt(req.body?.violations, 1, 20, 3);
    const maxViolations = sanitizeBoundedInt(req.body?.maxViolations, 1, 5, 3);
    const answeredCount = sanitizeBoundedInt(req.body?.answeredCount, 0, 500, 0);
    const totalQuestions = sanitizeBoundedInt(req.body?.totalQuestions, 0, 500, 0);

    // Reuse an existing pending request for the same student & exam if one is already open
    for (const existing of violationRequests.values()) {
      if (
        existing.status === 'pending' &&
        existing.examId === examId &&
        existing.studentId.toLowerCase() === studentId.toLowerCase()
      ) {
        existing.violations = violations;
        existing.answeredCount = answeredCount;
        existing.totalQuestions = totalQuestions;
        res.json({ request: existing });
        return;
      }
    }

    if (violationRequests.size >= MAX_VIOLATION_REQUESTS) {
      const oldestKey = violationRequests.keys().next().value;
      if (oldestKey) violationRequests.delete(oldestKey);
    }

    const id = crypto.randomUUID();
    const record: StoredViolationRequest = {
      id,
      examId,
      examTitle: examTitle || examId,
      studentName,
      studentId,
      studentClass: studentClass || '-',
      violations,
      maxViolations,
      answeredCount,
      totalQuestions,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    violationRequests.set(id, record);
    res.status(201).json({ request: record });
  });

  // API: Teacher Dashboard lists violation approval requests
  app.get('/api/violation-requests', (req: Request, res: Response) => {
    const examIdFilter = sanitizeShortText(req.query?.examId, 100);
    const list = Array.from(violationRequests.values())
      .filter(r => !examIdFilter || r.examId === examIdFilter)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ requests: list });
  });

  // API: Student polls ONLY the decision status of their own opaque request ID
  app.get('/api/violation-requests/:id/status', (req: Request, res: Response) => {
    const id = sanitizeShortText(req.params.id, 100);
    const record = violationRequests.get(id);
    if (!record) {
      res.status(404).json({ error: 'Permintaan tidak ditemukan.' });
      return;
    }
    res.json({
      status: record.status,
      decidedAt: record.decidedAt,
      teacherNote: record.teacherNote,
    });
  });

  // API: Teacher approves or rejects a student's violation request
  app.post('/api/violation-requests/:id/decision', (req: Request, res: Response) => {
    const id = sanitizeShortText(req.params.id, 100);
    const decision = req.body?.decision;
    const teacherNote = sanitizeShortText(req.body?.teacherNote, 200);

    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({ error: 'Keputusan harus berupa approved atau rejected.' });
      return;
    }

    const record = violationRequests.get(id);
    if (!record) {
      res.status(404).json({ error: 'Permintaan persetujuan tidak ditemukan.' });
      return;
    }

    record.status = decision;
    record.decidedAt = new Date().toISOString();
    if (teacherNote) {
      record.teacherNote = teacherNote;
    }

    res.json({ request: record });
  });

  // API: Teacher deletes a resolved/old violation request
  app.delete('/api/violation-requests/:id', (req: Request, res: Response) => {
    const id = sanitizeShortText(req.params.id, 100);
    violationRequests.delete(id);
    res.json({ deleted: true });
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
