import { AnswerValue, Exam, GoogleFormIdentityFields, Question } from '../types';

export interface FetchedGoogleFormData {
  title: string;
  description: string;
  embedUrl: string;
  actionUrl: string;
  sectionCount: number;
  identityFields: GoogleFormIdentityFields;
  questions: Question[];
  imageCount?: number;
  inlinedImageCount?: number;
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
  return data as FetchedGoogleFormData;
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

export async function submitAnswersToGoogleForm(
  exam: Exam,
  student: { name: string; nis: string; className: string },
  questions: Question[],
  answers: Record<string, AnswerValue>
): Promise<{ submitted: boolean; message: string }> {
  if (!exam.formActionUrl) {
    return { submitted: false, message: 'Ujian ini belum ditautkan ke Google Form asli.' };
  }

  const entries: Record<string, string | string[]> = { fvv: '1' };

  if (exam.sectionCount && exam.sectionCount > 0) {
    entries.pageHistory = Array.from({ length: exam.sectionCount + 1 }, (_, i) => String(i)).join(',');
  }

  if (exam.identityFields?.nameEntryId) {
    entries[exam.identityFields.nameEntryId] = student.name;
  }
  if (exam.identityFields?.nisEntryId) {
    entries[exam.identityFields.nisEntryId] = student.nis;
  }
  if (exam.identityFields?.classEntryId) {
    entries[exam.identityFields.classEntryId] = student.className;
  }
  if (exam.identityFields?.tokenEntryId) {
    entries[exam.identityFields.tokenEntryId] = exam.token;
  }

  for (const q of questions) {
    if (!q.entryId) continue;
    const val = answers[q.id];
    if (val === undefined || val === '') continue;

    if (q.type === 'checkbox' && Array.isArray(val)) {
      const selectedLabels = val
        .map(idx => q.options[idx])
        .filter((s): s is string => typeof s === 'string');
      if (selectedLabels.length > 0) {
        entries[q.entryId] = selectedLabels;
      }
    } else if (typeof val === 'number' && q.options[val] !== undefined) {
      entries[q.entryId] = q.options[val];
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
    message: 'Jawaban berhasil dikirim real-time ke Google Form & Google Sheets!',
  };
}
