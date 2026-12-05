import { AnswerValue, Exam, GoogleFormIdentityFields, Question } from '../types';

export interface FetchedGoogleFormData {
  title: string;
  description: string;
  embedUrl: string;
  actionUrl: string;
  fbzx?: string;
  collectsEmail?: boolean;
  sectionCount: number;
  identityFields: GoogleFormIdentityFields;
  questions: Question[];
  imageCount?: number;
  inlinedImageCount?: number;
  keyedCount?: number;
  isQuiz?: boolean;
  source?: 'public-html' | 'forms-api';
  warnings?: string[];
}

export interface GoogleSheetCheckResult {
  checked: boolean;
  accessible: boolean;
  alreadySubmitted: boolean;
  rowCount: number;
  nisColumnDetected?: boolean;
  message: string;
}

export function extractGoogleSheetId(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.hostname.toLowerCase() !== 'docs.google.com') return null;
    const match = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,120})(?:\/|$)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export function extractGoogleFormEditId(rawUrl?: string): {
  formId: string | null;
  isPublicResponderLink: boolean;
} {
  if (!rawUrl) return { formId: null, isPublicResponderLink: false };
  const trimmed = rawUrl.trim();
  if (!trimmed) return { formId: null, isPublicResponderLink: false };

  // Raw Form ID pasted directly (exclude responder IDs starting with 1FAIpQL)
  if (/^[a-zA-Z0-9_-]{20,120}$/.test(trimmed)) {
    if (trimmed.startsWith('1FAIpQL')) {
      return { formId: null, isPublicResponderLink: true };
    }
    return { formId: trimmed, isPublicResponderLink: false };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { formId: null, isPublicResponderLink: false };
    }
    const host = parsed.hostname.toLowerCase();
    if (host === 'forms.gle') {
      return { formId: null, isPublicResponderLink: true };
    }
    if (host === 'docs.google.com') {
      if (/^\/forms\/d\/e\//.test(parsed.pathname)) {
        return { formId: null, isPublicResponderLink: true };
      }
      const match = parsed.pathname.match(/^\/forms\/d\/([a-zA-Z0-9_-]{15,120})(?:\/|$)/);
      if (match && match[1] !== 'e') {
        return { formId: match[1], isPublicResponderLink: false };
      }
    }
  } catch {
    return { formId: null, isPublicResponderLink: false };
  }

  return { formId: null, isPublicResponderLink: false };
}

export function normalizeDriveImageUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:') return rawUrl.trim();
    if (u.hostname.toLowerCase() === 'drive.google.com') {
      const fileMatch = u.pathname.match(/^\/file\/d\/([a-zA-Z0-9_-]{10,120})(?:\/|$)/);
      const idParam = u.searchParams.get('id');
      const fileId = fileMatch?.[1] || (idParam && /^[a-zA-Z0-9_-]{10,120}$/.test(idParam) ? idParam : '');
      if (fileId) {
        return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1000`;
      }
    }
  } catch {
    // ignore
  }
  return rawUrl.trim();
}

export function getDisplayImageUrl(rawUrl?: string): string | undefined {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return undefined;

  if (/^data:image\/(png|jpeg|jpg|webp|gif|bmp|avif);base64,/i.test(trimmed)) {
    return trimmed;
  }

  try {
    const normalized = normalizeDriveImageUrl(trimmed);
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:') return undefined;
    const host = parsed.hostname.toLowerCase();
    const isGoogleImageHost =
      host === 'docs.google.com' ||
      host === 'drive.google.com' ||
      /^lh\d+(?:-[a-z0-9]+)?\.googleusercontent\.com$/.test(host);

    if (isGoogleImageHost) {
      return `/api/google-form/image?url=${encodeURIComponent(normalized)}`;
    }
    return normalized;
  } catch {
    return undefined;
  }
}

export function isPlaceholderGoogleFormUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  return (
    trimmed.includes('1FAIpQLSf...') ||
    trimmed.includes('1FAIpQLSc...') ||
    trimmed.includes('1FAIpQLS...')
  );
}

export async function fetchQuestionsFromGoogleForm(url: string): Promise<FetchedGoogleFormData> {
  const resp = await fetch('/api/google-form/fetch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.error || 'Gagal mengambil soal dari Google Form.');
  }
  return { ...(data as FetchedGoogleFormData), source: 'public-html' };
}

interface GoogleFormsApiAnswer {
  value?: string;
}

interface GoogleFormsApiQuestion {
  questionId?: string;
  required?: boolean;
  grading?: {
    pointValue?: number;
    correctAnswers?: {
      answers?: GoogleFormsApiAnswer[];
    };
  };
  choiceQuestion?: {
    type?: 'RADIO' | 'CHECKBOX' | 'DROP_DOWN' | 'CHOICE_TYPE_UNSPECIFIED';
    options?: Array<{ value?: string; isOther?: boolean }>;
  };
  textQuestion?: {
    paragraph?: boolean;
  };
}

interface GoogleFormsApiItem {
  itemId?: string;
  title?: string;
  description?: string;
  questionItem?: {
    question?: GoogleFormsApiQuestion;
    image?: {
      contentUri?: string;
      sourceUri?: string;
    };
  };
  imageItem?: {
    image?: {
      contentUri?: string;
      sourceUri?: string;
    };
  };
  pageBreakItem?: Record<string, unknown>;
}

interface GoogleFormsApiResponse {
  formId?: string;
  info?: {
    title?: string;
    documentTitle?: string;
    description?: string;
  };
  settings?: {
    quizSettings?: {
      isQuiz?: boolean;
    };
  };
  responderUri?: string;
  items?: GoogleFormsApiItem[];
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

function normalizeTextKey(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

function detectIdentityKind(
  title: string,
  type: Question['type']
): 'nameEntryId' | 'nisEntryId' | 'classEntryId' | 'tokenEntryId' | null {
  const normalized = normalizeTextKey(title);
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
  if (/^(token(\s*ujian)?|kode\s*(token|akses|ujian)|password\s*ujian)\s*[:*]?$/.test(normalized)) {
    return 'tokenEntryId';
  }
  return null;
}

function questionIdHexToEntryId(questionId?: string): string | undefined {
  if (!questionId || !/^[0-9a-fA-F]{1,10}$/.test(questionId.trim())) return undefined;
  const num = parseInt(questionId.trim(), 16);
  if (!Number.isSafeInteger(num) || num <= 0) return undefined;
  return `entry.${num}`;
}

function deriveFormResponseUrl(responderUri?: string): string {
  if (!responderUri) return '';
  try {
    const u = new URL(responderUri.trim());
    if (u.protocol !== 'https:' || u.hostname.toLowerCase() !== 'docs.google.com') return '';
    if (!/^\/forms\/d\/(?:e\/)?[a-zA-Z0-9_-]+/.test(u.pathname)) return '';
    const cleanedPath = u.pathname
      .replace(/\/viewform.*$/, '/formResponse')
      .replace(/\/edit.*$/, '/formResponse');
    if (cleanedPath.endsWith('/formResponse')) {
      return `${u.origin}${cleanedPath}`;
    }
    return `${u.origin}${cleanedPath.replace(/\/$/, '')}/formResponse`;
  } catch {
    return '';
  }
}

function pickSafeHttpsUri(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:') return undefined;
    return u.toString();
  } catch {
    return undefined;
  }
}

export async function fetchQuestionsAndKeysFromGoogleFormsApi(
  rawUrl: string,
  accessToken: string
): Promise<FetchedGoogleFormData> {
  const { formId, isPublicResponderLink } = extractGoogleFormEditId(rawUrl);
  if (!formId) {
    if (isPublicResponderLink) {
      throw new Error(
        'Tautan tersebut adalah link publik siswa (/forms/d/e/... atau forms.gle). Untuk mengimpor soal beserta kunci jawaban, tempel tautan editor Google Form dari address bar browser (contoh: https://docs.google.com/forms/d/1ABC.../edit).'
      );
    }
    throw new Error(
      'URL Editor Google Form tidak valid. Salin tautan dari address bar saat Anda membuka Google Form sebagai guru/editor (https://docs.google.com/forms/d/.../edit).'
    );
  }

  const safeFormId = encodeURIComponent(formId.trim());
  const resp = await fetch(`https://forms.googleapis.com/v1/forms/${safeFormId}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  const payload = (await resp.json().catch(() => ({}))) as GoogleFormsApiResponse;
  if (!resp.ok) {
    if (resp.status === 401) {
      throw new Error('AUTH_EXPIRED');
    }
    if (resp.status === 403) {
      throw new Error(
        'Akun Google yang masuk tidak memiliki izin editor pada Google Form ini. Pastikan Anda masuk menggunakan akun Google pemilik/editor formulir.'
      );
    }
    if (resp.status === 404) {
      throw new Error(
        'Google Form tidak ditemukan. Periksa kembali tautan editor (https://docs.google.com/forms/d/.../edit) yang Anda tempel.'
      );
    }
    throw new Error(
      payload?.error?.message || 'Gagal membaca data Google Form dari Google Forms API.'
    );
  }

  const items = Array.isArray(payload.items) ? payload.items : [];
  const isQuiz = Boolean(payload.settings?.quizSettings?.isQuiz);
  const warnings: string[] = [];

  if (!isQuiz) {
    warnings.push(
      'Pengaturan "Jadikan ini sebagai kuis" belum aktif di Google Form ini, sehingga kunci jawaban belum tersedia. Aktifkan mode Kuis & isi kunci jawaban di Google Form lalu impor ulang, atau tandai kunci secara manual di tab Butir Soal.'
    );
  }

  let sectionCount = 0;
  let pendingImageUri: string | undefined;

  interface RawParsedItem {
    question: Question;
    identityKind: 'nameEntryId' | 'nisEntryId' | 'classEntryId' | 'tokenEntryId' | null;
  }

  const rawItems: RawParsedItem[] = [];

  for (const item of items) {
    if (item.pageBreakItem) {
      sectionCount++;
      continue;
    }

    if (item.imageItem?.image) {
      pendingImageUri =
        pickSafeHttpsUri(item.imageItem.image.contentUri) ||
        pickSafeHttpsUri(item.imageItem.image.sourceUri);
      continue;
    }

    const qItem = item.questionItem;
    const q = qItem?.question;
    if (!qItem || !q) continue;

    const title = (item.title || '').trim();
    const description = (item.description || '').trim() || undefined;
    const imageUri =
      pickSafeHttpsUri(qItem.image?.contentUri) ||
      pickSafeHttpsUri(qItem.image?.sourceUri) ||
      pendingImageUri;
    pendingImageUri = undefined;

    let type: Question['type'] = 'short_answer';
    let options: string[] = [];
    let submitOptions: string[] = [];

    if (q.choiceQuestion) {
      const choiceType = q.choiceQuestion.type;
      if (choiceType === 'CHECKBOX') {
        type = 'checkbox';
      } else if (choiceType === 'DROP_DOWN') {
        type = 'dropdown';
      } else {
        type = 'multiple_choice';
      }
      const validOpts = (q.choiceQuestion.options || []).filter(
        opt => !opt.isOther && typeof opt.value === 'string' && opt.value.trim().length > 0
      );
      options = validOpts.map(opt => (opt.value || '').trim());
      submitOptions = validOpts.map(opt => opt.value || '');
    } else if (q.textQuestion) {
      type = q.textQuestion.paragraph ? 'paragraph' : 'short_answer';
    } else {
      continue;
    }

    if (!title && options.length === 0 && !imageUri) continue;

    const answerValues = (q.grading?.correctAnswers?.answers || [])
      .map(a => (typeof a.value === 'string' ? a.value.trim() : ''))
      .filter(Boolean);

    const pointValue =
      typeof q.grading?.pointValue === 'number' && q.grading.pointValue > 0
        ? q.grading.pointValue
        : 10;

    let correctAnswer = -1;
    let correctAnswers: number[] | undefined;
    let correctAnswerTexts: string[] | undefined;

    if (type === 'multiple_choice' || type === 'dropdown') {
      for (const ansVal of answerValues) {
        let matchedIdx = options.findIndex(opt => opt === ansVal);
        if (matchedIdx === -1) {
          const normAns = normalizeTextKey(ansVal);
          matchedIdx = options.findIndex(opt => normalizeTextKey(opt) === normAns);
        }
        if (matchedIdx !== -1) {
          correctAnswer = matchedIdx;
          break;
        }
      }
    } else if (type === 'checkbox') {
      const matchedIndices: number[] = [];
      for (const ansVal of answerValues) {
        let matchedIdx = options.findIndex(opt => opt === ansVal);
        if (matchedIdx === -1) {
          const normAns = normalizeTextKey(ansVal);
          matchedIdx = options.findIndex(opt => normalizeTextKey(opt) === normAns);
        }
        if (matchedIdx !== -1 && !matchedIndices.includes(matchedIdx)) {
          matchedIndices.push(matchedIdx);
        }
      }
      if (matchedIndices.length > 0) {
        correctAnswers = matchedIndices.sort((a, b) => a - b);
      }
    } else if (type === 'short_answer' && answerValues.length > 0) {
      correctAnswerTexts = answerValues;
    }

    const fallbackEntryId = questionIdHexToEntryId(q.questionId);

    const questionObj: Question = {
      id: `gf-api-${item.itemId || q.questionId || rawItems.length + 1}`,
      entryId: fallbackEntryId,
      text: title || `Pertanyaan #${rawItems.length + 1}`,
      description,
      type,
      required: Boolean(q.required),
      options,
      submitOptions: submitOptions.length > 0 ? submitOptions : undefined,
      correctAnswer,
      correctAnswers,
      correctAnswerTexts,
      points: pointValue,
      imageUrl: imageUri,
    };

    rawItems.push({
      question: questionObj,
      identityKind: detectIdentityKind(title, type),
    });
  }

  const nonIdentityCount = rawItems.filter(r => r.identityKind === null).length;
  const fallbackIdentityFields: GoogleFormIdentityFields = {};
  const questions: Question[] = [];

  for (const item of rawItems) {
    if (item.identityKind && nonIdentityCount > 0 && !fallbackIdentityFields[item.identityKind]) {
      if (item.question.entryId) {
        fallbackIdentityFields[item.identityKind] = item.question.entryId;
      }
      if (
        item.identityKind === 'classEntryId' &&
        item.question.submitOptions &&
        item.question.submitOptions.length > 0
      ) {
        fallbackIdentityFields.classOptions = item.question.submitOptions;
      }
    } else {
      questions.push(item.question);
    }
  }

  if (questions.length === 0) {
    throw new Error('Tidak ditemukan butir soal pilihan ganda/isian pada Google Form ini.');
  }

  // Merge with public responder form to obtain authoritative entry.XXXX IDs, fbzx, formActionUrl, identityFields, and inlined images
  let embedUrl = payload.responderUri || `https://docs.google.com/forms/d/${formId}/viewform?embedded=true`;
  let actionUrl = deriveFormResponseUrl(payload.responderUri);
  let fbzx: string | undefined;
  let collectsEmail = false;
  let identityFields: GoogleFormIdentityFields = { ...fallbackIdentityFields };

  if (payload.responderUri) {
    try {
      const publicData = await fetchQuestionsFromGoogleForm(payload.responderUri);
      embedUrl = publicData.embedUrl || embedUrl;
      actionUrl = publicData.actionUrl || actionUrl;
      fbzx = publicData.fbzx;
      collectsEmail = Boolean(publicData.collectsEmail);
      identityFields = {
        ...fallbackIdentityFields,
        ...publicData.identityFields,
      };
      if (publicData.sectionCount > sectionCount) {
        sectionCount = publicData.sectionCount;
      }
      if (publicData.warnings && publicData.warnings.length > 0) {
        warnings.push(...publicData.warnings);
      }

      // Map authoritative entryIds, raw submitOptions, and already-inlined base64 images from public parser onto API questions
      const usedPublicIdx = new Set<number>();
      for (let i = 0; i < questions.length; i++) {
        const apiQ = questions[i];
        const normTitle = normalizeTextKey(apiQ.text);

        let matchIdx = publicData.questions.findIndex(
          (pq, idx) => !usedPublicIdx.has(idx) && normalizeTextKey(pq.text) === normTitle
        );
        if (matchIdx === -1 && apiQ.entryId) {
          matchIdx = publicData.questions.findIndex(
            (pq, idx) => !usedPublicIdx.has(idx) && pq.entryId === apiQ.entryId
          );
        }
        if (matchIdx === -1 && i < publicData.questions.length && !usedPublicIdx.has(i)) {
          const candidate = publicData.questions[i];
          if (candidate.options.length === apiQ.options.length) {
            matchIdx = i;
          }
        }

        if (matchIdx !== -1) {
          usedPublicIdx.add(matchIdx);
          const pq = publicData.questions[matchIdx];
          if (pq.entryId) apiQ.entryId = pq.entryId;
          if (pq.submitOptions && pq.submitOptions.length === apiQ.options.length) {
            apiQ.submitOptions = pq.submitOptions;
          }
          if (pq.imageUrl && pq.imageUrl.startsWith('data:image/')) {
            apiQ.imageUrl = pq.imageUrl;
          } else if (!apiQ.imageUrl && pq.imageUrl) {
            apiQ.imageUrl = pq.imageUrl;
          }
        }
      }
    } catch {
      warnings.push(
        'Soal & kunci jawaban berhasil diimpor, namun halaman publik Google Form tidak dapat dibaca (pastikan opsi "Batasi ke 1 jawaban" dan "Khusus organisasi" DIMATIKAN di Setelan Google Form agar jawaban siswa dari Blogspot bisa tersimpan ke Google Form & Google Sheets).'
      );
    }
  }

  // Ensure any remaining external Google image URLs are inlined permanently for Blogspot
  let imageCount = 0;
  let inlinedImageCount = 0;
  for (const q of questions) {
    if (!q.imageUrl) continue;
    imageCount++;
    if (q.imageUrl.startsWith('data:image/')) {
      inlinedImageCount++;
      continue;
    }
    try {
      const dataUri = await inlineQuestionImage(q.imageUrl);
      q.imageUrl = dataUri;
      inlinedImageCount++;
    } catch {
      // Keep original URL if inlining fails
    }
  }

  const keyedCount = questions.filter(
    q =>
      q.correctAnswer >= 0 ||
      (Array.isArray(q.correctAnswers) && q.correctAnswers.length > 0) ||
      (Array.isArray(q.correctAnswerTexts) && q.correctAnswerTexts.length > 0)
  ).length;

  if (isQuiz && keyedCount === 0) {
    warnings.push(
      'Google Form sudah dalam mode Kuis, tetapi belum ada soal yang diberi Kunci Jawaban di Google Form. Silakan isi Kunci Jawaban di Google Form lalu impor ulang, atau pilih langsung di tab Butir Soal.'
    );
  }

  return {
    title: payload.info?.title || payload.info?.documentTitle || 'Ujian Google Form',
    description: payload.info?.description || '',
    embedUrl,
    actionUrl,
    fbzx,
    collectsEmail,
    sectionCount,
    identityFields,
    questions,
    imageCount,
    inlinedImageCount,
    keyedCount,
    isQuiz,
    source: 'forms-api',
    warnings,
  };
}

export async function inlineQuestionImage(url: string): Promise<string> {
  const resp = await fetch('/api/google-form/inline-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || typeof data.dataUri !== 'string') {
    throw new Error(data.error || 'Gagal menyematkan gambar.');
  }
  return data.dataUri;
}

export async function checkStudentSubmissionInGoogleSheet(
  sheetUrl: string,
  nis?: string
): Promise<GoogleSheetCheckResult> {
  const resp = await fetch('/api/google-sheet/check-submission', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sheetUrl, nis: nis || '' }),
  });

  const data = await resp.json().catch(() => ({}));
  return {
    checked: Boolean(data.checked),
    accessible: Boolean(data.accessible),
    alreadySubmitted: Boolean(data.alreadySubmitted),
    rowCount: typeof data.rowCount === 'number' ? data.rowCount : 0,
    nisColumnDetected: Boolean(data.nisColumnDetected),
    message: typeof data.message === 'string' ? data.message : 'Status Google Sheets tidak diketahui.',
  };
}

export const GOOGLE_APPS_SCRIPT_TEMPLATE = `// ==========================================================
// CBT GOOGLE SHEETS RECEIVER (Tempel di Ekstensi -> Apps Script)
// 1. Buka Google Sheets Anda -> menu Ekstensi -> Apps Script
// 2. Hapus kode lama, tempel seluruh kode ini, lalu klik Simpan
// 3. Klik Terapkan (Deploy) -> Deployment baru -> Jenis: Aplikasi Web
// 4. Jalankan sebagai: Saya (Me) | Yang memiliki akses: Siapa saja (Anyone)
// 5. Salin URL Aplikasi Web (.../exec) lalu tempel ke Dashboard Guru CBT
// ==========================================================

function doGet(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, sheetName: sheet.getName() }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var raw = (e && e.parameter && e.parameter.payload)
      ? e.parameter.payload
      : (e && e.postData && e.postData.contents ? e.postData.contents : '{}');
    var data = JSON.parse(raw);
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();

    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        'Timestamp',
        'Nama Lengkap',
        'Nomor Ujian',
        'Kelas',
        'Email',
        'Judul Ujian',
        'Score',
        'Benar',
        'Total Soal',
        'Terjawab',
        'Pelanggaran Tab',
        'Detail Jawaban'
      ]);
    }

    var scoreText = (data.hasAnswerKeys && typeof data.score === 'number')
      ? data.score + ' / 100'
      : '-';

    sheet.appendRow([
      new Date(),
      data.studentName || '',
      data.studentId || '',
      data.studentClass || '',
      data.studentEmail || '',
      data.examTitle || '',
      scoreText,
      data.hasAnswerKeys ? (data.correctCount + ' / ' + data.gradedCount) : '-',
      data.totalQuestions || 0,
      data.answeredCount || 0,
      data.tabSwitches || 0,
      typeof data.answersSummary === 'string' ? data.answersSummary : JSON.stringify(data.answers || {})
    ]);

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}`;

export async function checkGoogleFormSubmitReadiness(
  urlOrActionUrl: string
): Promise<{ ok: boolean; message: string; requiredCount?: number; collectsEmail?: boolean }> {
  const isAction = /\/formResponse$/.test(urlOrActionUrl.trim());
  const resp = await fetch('/api/google-form/check-ready', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(isAction ? { actionUrl: urlOrActionUrl } : { url: urlOrActionUrl }),
  });
  const data = await resp.json().catch(() => ({}));
  return {
    ok: Boolean(data.ok),
    message: typeof data.message === 'string' ? data.message : 'Status kesiapan Google Form tidak diketahui.',
    requiredCount: typeof data.requiredCount === 'number' ? data.requiredCount : undefined,
    collectsEmail: Boolean(data.collectsEmail),
  };
}

export async function testGoogleSheetWebhook(
  webhookUrl: string
): Promise<{ ok: boolean; message: string }> {
  const resp = await fetch('/api/google-sheet/test-webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ webhookUrl }),
  });
  const data = await resp.json().catch(() => ({}));
  return {
    ok: Boolean(data.ok),
    message: typeof data.message === 'string' ? data.message : 'Status Apps Script tidak diketahui.',
  };
}

export async function submitAnswersToGoogleSheetWebhook(
  exam: Exam,
  student: { name: string; nis: string; className: string; email?: string },
  evalSummary: {
    hasAnswerKeys: boolean;
    score: number;
    correctCount: number;
    gradedCount: number;
    answeredCount: number;
    totalQuestions: number;
  },
  questions: Question[],
  answers: Record<string, AnswerValue>,
  tabSwitches: number
): Promise<{ submitted: boolean; message: string }> {
  const webhookUrl = (exam.googleSheetWebhookUrl || '').trim();
  if (!webhookUrl) {
    return { submitted: false, message: '' };
  }

  const summaryParts: string[] = [];
  questions.forEach((q, idx) => {
    const val = answers[q.id];
    const opts = q.options || [];
    let label = '-';
    if (Array.isArray(val)) {
      label = val.map(i => opts[i] ?? String(i)).join(', ') || '-';
    } else if (typeof val === 'number' && opts[val] !== undefined) {
      label = opts[val];
    } else if (typeof val === 'string' && val.trim() !== '') {
      label = val.trim();
    }
    summaryParts.push(`${idx + 1}. ${label}`);
  });

  const resp = await fetch('/api/google-sheet/submit-webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      webhookUrl,
      payload: {
        examId: exam.id,
        examTitle: exam.title,
        studentName: student.name,
        studentId: student.nis,
        studentClass: student.className,
        studentEmail: student.email || '',
        hasAnswerKeys: evalSummary.hasAnswerKeys,
        score: evalSummary.score,
        correctCount: evalSummary.correctCount,
        gradedCount: evalSummary.gradedCount,
        answeredCount: evalSummary.answeredCount,
        totalQuestions: evalSummary.totalQuestions,
        tabSwitches,
        answersSummary: summaryParts.join(' | '),
      },
    }),
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.submitted) {
    return {
      submitted: false,
      message: data.error || 'Gagal mengirim hasil langsung ke Google Sheets via Apps Script.',
    };
  }

  return {
    submitted: true,
    message: 'Hasil & nilai ujian berhasil tersimpan langsung ke Google Sheets (via Apps Script)!',
  };
}

export async function submitAnswersToGoogleForm(
  exam: Exam,
  student: { name: string; nis: string; className: string; email?: string },
  questions: Question[],
  answers: Record<string, AnswerValue>,
  forceFillText = false
): Promise<{ submitted: boolean; message: string }> {
  if (!exam.formActionUrl) {
    return { submitted: false, message: 'Ujian ini belum ditautkan ke Google Form asli.' };
  }

  const pageCount = Math.max(0, exam.sectionCount || 0);
  const entries: Record<string, string | string[]> = {
    pageHistory: Array.from({ length: pageCount + 1 }, (_, i) => String(i)).join(','),
  };

  if (exam.collectsEmail && student.email) {
    entries.emailAddress = student.email.trim();
  }

  if (exam.identityFields?.nameEntryId) {
    entries[exam.identityFields.nameEntryId] = student.name;
  }
  if (exam.identityFields?.nisEntryId) {
    entries[exam.identityFields.nisEntryId] = student.nis;
  }
  if (exam.identityFields?.classEntryId) {
    const exactClass =
      exam.identityFields.classOptions?.find(
        opt => opt.trim().toLowerCase() === student.className.trim().toLowerCase()
      ) || student.className;
    entries[exam.identityFields.classEntryId] = exactClass;
  }
  if (exam.identityFields?.tokenEntryId) {
    entries[exam.identityFields.tokenEntryId] = exam.token;
  }

  for (const q of questions) {
    if (!q.entryId) continue;
    const val = answers[q.id];
    if (val === undefined || val === '') {
      if (forceFillText && q.required && (q.type === 'short_answer' || q.type === 'paragraph')) {
        entries[q.entryId] = '-';
      }
      continue;
    }

    const rawOpts =
      q.submitOptions && q.submitOptions.length === q.options.length ? q.submitOptions : q.options;

    if (q.type === 'checkbox' && Array.isArray(val)) {
      const selectedLabels = val
        .map(idx => rawOpts[idx])
        .filter((s): s is string => typeof s === 'string');
      if (selectedLabels.length > 0) {
        entries[`${q.entryId}_sentinel`] = '';
        entries[q.entryId] = selectedLabels;
      }
    } else if (typeof val === 'number' && rawOpts[val] !== undefined) {
      entries[q.entryId] = rawOpts[val];
    } else if (typeof val === 'string') {
      entries[q.entryId] = val;
    }
  }

  const resp = await fetch('/api/google-form/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      actionUrl: exam.formActionUrl,
      entries,
    }),
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.submitted) {
    return {
      submitted: false,
      message: data.error || 'Gagal mengirim jawaban ke Google Form.',
    };
  }

  return {
    submitted: true,
    message: 'Jawaban berhasil dikirim & terkonfirmasi masuk ke Google Form & Google Sheets!',
  };
}
