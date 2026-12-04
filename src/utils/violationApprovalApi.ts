import { ViolationApprovalRequest, ViolationApprovalStatus } from '../types';

const LOCAL_REQUESTS_KEY = 'cbt_violation_requests_v1';

function loadLocalRequests(): ViolationApprovalRequest[] {
  try {
    const raw = localStorage.getItem(LOCAL_REQUESTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ViolationApprovalRequest[]) : [];
  } catch {
    return [];
  }
}

function saveLocalRequests(items: ViolationApprovalRequest[]) {
  try {
    localStorage.setItem(LOCAL_REQUESTS_KEY, JSON.stringify(items.slice(0, 200)));
  } catch {
    // ignore storage quota errors
  }
}

export async function createViolationApprovalRequest(payload: {
  examId: string;
  examTitle: string;
  studentName: string;
  studentId: string;
  studentClass: string;
  violations: number;
  maxViolations: number;
  answeredCount: number;
  totalQuestions: number;
}): Promise<ViolationApprovalRequest> {
  try {
    const resp = await fetch('/api/violation-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (resp.ok) {
      const data = (await resp.json()) as { request: ViolationApprovalRequest };
      if (data?.request) {
        const local = loadLocalRequests().filter(r => r.id !== data.request.id);
        saveLocalRequests([data.request, ...local]);
        return data.request;
      }
    }
  } catch {
    // fall back to localStorage sync
  }

  const fallback: ViolationApprovalRequest = {
    id: 'vr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
    ...payload,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  const local = loadLocalRequests();
  saveLocalRequests([fallback, ...local]);
  return fallback;
}

export async function fetchViolationApprovalRequests(examId?: string): Promise<ViolationApprovalRequest[]> {
  try {
    const qs = examId ? `?examId=${encodeURIComponent(examId)}` : '';
    const resp = await fetch(`/api/violation-requests${qs}`, { cache: 'no-store' });
    if (resp.ok) {
      const data = (await resp.json()) as { requests: ViolationApprovalRequest[] };
      if (Array.isArray(data?.requests)) {
        // Merge with any offline local-only requests
        const serverIds = new Set(data.requests.map(r => r.id));
        const localOnly = loadLocalRequests().filter(
          r => !serverIds.has(r.id) && (!examId || r.examId === examId)
        );
        return [...data.requests, ...localOnly];
      }
    }
  } catch {
    // fall back to localStorage
  }

  const all = loadLocalRequests();
  return examId ? all.filter(r => r.examId === examId) : all;
}

export async function getViolationRequestStatus(
  requestId: string
): Promise<{ status: ViolationApprovalStatus; teacherNote?: string } | null> {
  try {
    const resp = await fetch(`/api/violation-requests/${encodeURIComponent(requestId)}/status`, {
      cache: 'no-store',
    });
    if (resp.ok) {
      const data = (await resp.json()) as { status?: ViolationApprovalStatus; teacherNote?: string };
      if (data?.status === 'pending' || data?.status === 'approved' || data?.status === 'rejected') {
        const local = loadLocalRequests();
        const idx = local.findIndex(r => r.id === requestId);
        if (idx !== -1 && local[idx].status !== data.status) {
          local[idx] = { ...local[idx], status: data.status, teacherNote: data.teacherNote };
          saveLocalRequests(local);
        }
        return { status: data.status, teacherNote: data.teacherNote };
      }
    }
  } catch {
    // fall back to localStorage
  }

  const found = loadLocalRequests().find(r => r.id === requestId);
  return found ? { status: found.status, teacherNote: found.teacherNote } : null;
}

export async function decideViolationApprovalRequest(
  requestId: string,
  decision: 'approved' | 'rejected',
  teacherNote?: string
): Promise<ViolationApprovalRequest | null> {
  const local = loadLocalRequests();
  const idx = local.findIndex(r => r.id === requestId);
  if (idx !== -1) {
    local[idx] = {
      ...local[idx],
      status: decision,
      decidedAt: new Date().toISOString(),
      teacherNote: teacherNote?.trim() || undefined,
    };
    saveLocalRequests(local);
  }

  try {
    const resp = await fetch(`/api/violation-requests/${encodeURIComponent(requestId)}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, teacherNote: teacherNote?.trim() || '' }),
    });
    if (resp.ok) {
      const data = (await resp.json()) as { request: ViolationApprovalRequest };
      if (data?.request) {
        const refreshed = loadLocalRequests().filter(r => r.id !== data.request.id);
        saveLocalRequests([data.request, ...refreshed]);
        return data.request;
      }
    }
  } catch {
    // localStorage already updated
  }

  return idx !== -1 ? local[idx] : null;
}

export async function deleteViolationApprovalRequest(requestId: string): Promise<void> {
  const remaining = loadLocalRequests().filter(r => r.id !== requestId);
  saveLocalRequests(remaining);

  try {
    await fetch(`/api/violation-requests/${encodeURIComponent(requestId)}`, {
      method: 'DELETE',
    });
  } catch {
    // ignore network error
  }
}

export function computeTeacherPinHash(examId: string, pin: string): number {
  const str = `${examId}::pin::${pin.trim().toUpperCase()}`;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
