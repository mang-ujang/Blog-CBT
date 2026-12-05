import { Exam } from '../types';
import { extractGoogleSheetId, normalizeDriveImageUrl } from './googleFormApi';
import { computeTeacherPinHash } from './violationApprovalApi';

export type BloggerScriptMode = 'cbt-native' | 'google-form';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function serializeForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function generateBloggerHTMLSnippet(
  exam: Exam,
  mode: BloggerScriptMode = 'cbt-native'
): string {
  const safeTitle = escapeHtml(exam.title);
  const safeSubject = escapeHtml(exam.subject);
  const safeClass = escapeHtml(exam.className);
  const maxViolations = Math.min(5, Math.max(1, exam.antiCheat.maxTabSwitches || 3));
  const requireTeacherApprovalOnLimit = exam.antiCheat.requireTeacherApprovalOnLimit !== false;
  const teacherUnlockHash = computeTeacherPinHash(
    exam.id,
    exam.antiCheat.teacherUnlockCode || 'GURU2026'
  );
  const googleSheetId = extractGoogleSheetId(exam.googleSheetUrl || '') || '';
  const passingScore = Math.min(100, Math.max(0, Number(exam.passingScore) || 75));
  const preparedQuestions = exam.questions.map(q => ({
    ...q,
    imageUrl: q.imageUrl ? normalizeDriveImageUrl(q.imageUrl) : undefined
  }));
  const serializedQuestions = serializeForScript(preparedQuestions);

  const sharedHeadStyles = `  /* ======================================================= */
  /* CSS PENGHILANG HEADER & SIDEBAR BLOGGER (PC & MOBILE) */
  /* ======================================================= */
  #navbar, #navbar-iframe,
  header, .header, #header-wrapper, .header-outer, .header-inner, .mobile-header-inner,
  .sidebar, .sidebar-container, #sidebar-wrapper, .main-sidebar, .widget-sidebar,
  .footer, .footer-container, #footer-wrapper, footer,
  .blog-pager, .comments, .post-footer, .post-meta,
  .mobile-index-contents, #mobile-bar, .blog-admin,
  #outer-wrapper > header, #outer-wrapper > aside {
    display: none !important;
    visibility: hidden !important;
    opacity: 0 !important;
    height: 0 !important;
    max-height: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
    overflow: hidden !important;
  }

  /* Paksa body & html menjadi layar penuh (Fullscreen CBT) */
  html, body {
    background-color: #0f172a !important;
    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif !important;
    margin: 0 !important;
    padding: 0 !important;
    width: 100% !important;
    min-height: 100vh !important;
    min-height: 100dvh !important;
    color: #f8fafc !important;
    -webkit-text-size-adjust: 100%;
  }

  /* Reset container pembawa Blogger */
  .content-inner, .main-inner, .content, .main, div.content, div.main, .post-body {
    width: 100% !important;
    max-width: 100% !important;
    padding: 0 !important;
    margin: 0 !important;
    background: transparent !important;
    border: none !important;
    box-shadow: none !important;
  }

  /* Desain Portal Ujian CBT Profesional Fullscreen + Ruang Aman Tombol Back/Home HP */
  #cbt-container {
    position: fixed !important;
    inset: 0 !important;
    z-index: 99999 !important;
    width: 100vw !important;
    height: 100vh !important;
    height: 100dvh !important;
    overflow-y: auto !important;
    -webkit-overflow-scrolling: touch !important;
    padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px)) !important;
    background: #0f172a !important;
    box-sizing: border-box !important;
  }

  .cbt-shell {
    max-width: 960px;
    margin: 16px auto;
    background: #1e293b;
    border-radius: 14px;
    box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.7);
    overflow: hidden;
    border: 1px solid #334155;
  }

  .cbt-header {
    background: linear-gradient(135deg, #2563eb, #1d4ed8);
    color: white;
    padding: 16px 24px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
  }

  .cbt-title h2 {
    margin: 0;
    font-size: 1.15rem;
    font-weight: 700;
  }

  .cbt-title p {
    margin: 4px 0 0 0;
    font-size: 0.8rem;
    opacity: 0.9;
  }

  .cbt-timer-box {
    background: rgba(15, 23, 42, 0.65);
    border: 1px solid rgba(255, 255, 255, 0.2);
    padding: 8px 16px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: bold;
    font-size: 1.1rem;
    color: #f59e0b;
  }

  #cbt-login-screen {
    padding: 40px 20px;
    text-align: center;
    max-width: 480px;
    margin: 0 auto;
  }

  #cbt-login-screen input, #cbt-login-screen select {
    width: 100%;
    padding: 13px 16px;
    font-size: 1rem;
    background: #0f172a;
    border: 2px solid #475569;
    color: white;
    border-radius: 10px;
    margin: 10px 0;
    text-align: center;
    box-sizing: border-box;
  }

  #cbt-login-screen button {
    background: #2563eb;
    color: white;
    border: none;
    padding: 14px 24px;
    font-size: 1rem;
    font-weight: bold;
    border-radius: 10px;
    cursor: pointer;
    width: 100%;
    margin-top: 8px;
  }

  #cbt-login-screen button:hover { background: #1d4ed8; }
  #cbt-login-screen button:disabled { opacity: 0.65; cursor: wait; }

  .cbt-error-box {
    display: none;
    background: rgba(220, 38, 38, 0.15);
    border: 1px solid rgba(239, 68, 68, 0.5);
    color: #fca5a5;
    padding: 12px;
    border-radius: 10px;
    font-size: 0.85rem;
    margin-bottom: 12px;
    text-align: left;
    line-height: 1.45;
  }

  .cbt-notice-box {
    display: none;
    background: rgba(16, 185, 129, 0.15);
    border: 1px solid rgba(16, 185, 129, 0.45);
    color: #6ee7b7;
    padding: 12px;
    border-radius: 10px;
    font-size: 0.85rem;
    margin-bottom: 12px;
    text-align: left;
    line-height: 1.45;
  }

  .violation-banner {
    background: #dc2626;
    color: white;
    padding: 10px 16px;
    text-align: center;
    font-weight: bold;
    display: none;
    font-size: 0.88rem;
  }

  .cbt-header-right {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .cbt-btn-fs-mini {
    display: none;
    background: rgba(15, 23, 42, 0.75);
    color: #93c5fd;
    border: 1px solid rgba(147, 197, 253, 0.45);
    padding: 7px 12px;
    border-radius: 10px;
    font-size: 0.78rem;
    font-weight: 700;
    cursor: pointer;
  }

  .cbt-fs-overlay {
    display: none;
    position: fixed;
    inset: 0;
    z-index: 100000;
    background: rgba(2, 6, 23, 0.92);
    align-items: center;
    justify-content: center;
    padding: 20px;
    box-sizing: border-box;
  }

  .cbt-fs-card {
    background: #1e293b;
    border: 1px solid #3b82f6;
    border-radius: 16px;
    max-width: 420px;
    width: 100%;
    padding: 24px;
    text-align: center;
    color: #f8fafc;
    box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.8);
  }

  .cbt-fs-btn {
    width: 100%;
    background: #2563eb;
    color: #fff;
    border: none;
    padding: 13px 18px;
    border-radius: 10px;
    font-size: 0.95rem;
    font-weight: 700;
    cursor: pointer;
    margin-top: 14px;
  }

  .cbt-fs-skip {
    width: 100%;
    background: transparent;
    color: #94a3b8;
    border: none;
    padding: 10px;
    font-size: 0.8rem;
    cursor: pointer;
    margin-top: 6px;
  }

  .cbt-resume-box {
    display: none;
    background: rgba(37, 99, 235, 0.16);
    border: 1px solid rgba(59, 130, 246, 0.5);
    border-radius: 12px;
    padding: 14px;
    margin-bottom: 14px;
    text-align: left;
  }

  .cbt-resume-actions {
    display: flex;
    gap: 8px;
    margin-top: 10px;
    flex-wrap: wrap;
  }

  .cbt-resume-btn {
    flex: 1;
    background: #10b981 !important;
    color: #ffffff !important;
    padding: 10px 14px !important;
    font-size: 0.88rem !important;
    margin-top: 0 !important;
  }

  .cbt-resume-discard {
    background: #334155 !important;
    color: #cbd5e1 !important;
    width: auto !important;
    padding: 10px 14px !important;
    font-size: 0.82rem !important;
    margin-top: 0 !important;
  }

  .cbt-vlock-overlay {
    display: none;
    position: fixed;
    inset: 0;
    z-index: 100001;
    background: rgba(2, 6, 23, 0.96);
    align-items: center;
    justify-content: center;
    padding: 20px;
    box-sizing: border-box;
  }

  .cbt-vlock-card {
    background: #1e293b;
    border: 1px solid rgba(239, 68, 68, 0.55);
    border-radius: 16px;
    max-width: 460px;
    width: 100%;
    padding: 24px;
    text-align: center;
    color: #f8fafc;
    box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.85);
  }

  .cbt-vlock-badge {
    display: inline-block;
    background: rgba(220, 38, 38, 0.2);
    color: #fca5a5;
    border: 1px solid rgba(239, 68, 68, 0.45);
    padding: 4px 12px;
    border-radius: 999px;
    font-size: 0.78rem;
    font-weight: 700;
    margin-bottom: 10px;
  }

  .cbt-vlock-input {
    width: 100%;
    padding: 12px 14px;
    font-size: 0.95rem;
    background: #0f172a;
    border: 1px solid #475569;
    color: #ffffff;
    border-radius: 10px;
    margin-top: 10px;
    text-align: center;
    box-sizing: border-box;
  }

  .cbt-vlock-actions {
    display: flex;
    gap: 10px;
    margin-top: 12px;
    flex-wrap: wrap;
  }

  .cbt-btn-approve {
    flex: 1;
    background: #10b981;
    color: #ffffff;
    border: none;
    padding: 11px 14px;
    border-radius: 10px;
    font-size: 0.85rem;
    font-weight: 700;
    cursor: pointer;
  }

  .cbt-btn-reject {
    flex: 1;
    background: #dc2626;
    color: #ffffff;
    border: none;
    padding: 11px 14px;
    border-radius: 10px;
    font-size: 0.85rem;
    font-weight: 700;
    cursor: pointer;
  }

  .cbt-btn-continue {
    width: 100%;
    background: #10b981;
    color: #ffffff;
    border: none;
    padding: 13px 18px;
    border-radius: 10px;
    font-size: 0.95rem;
    font-weight: 700;
    cursor: pointer;
    margin-top: 14px;
  }

  .cbt-vlock-err {
    display: none;
    color: #fca5a5;
    font-size: 0.8rem;
    margin-top: 8px;
  }`;

  const sharedSheetCheckScript = `  function normalizeNisVal(val) {
    return String(val === null || val === undefined ? '' : val).trim().toLowerCase().replace(/\\s+/g, '');
  }

  function stripLeadingZeros(val) {
    let s = val;
    while (s.length > 1 && s.charAt(0) === '0') {
      s = s.slice(1);
    }
    return s;
  }

  function isAllDigits(val) {
    if (!val) return false;
    for (let i = 0; i < val.length; i++) {
      const code = val.charCodeAt(i);
      if (code < 48 || code > 57) return false;
    }
    return true;
  }

  function isNisMatch(cellText, targetNis) {
    const a = normalizeNisVal(cellText);
    const b = normalizeNisVal(targetNis);
    if (!a || !b) return false;
    if (a === b) return true;
    if (isAllDigits(a) && isAllDigits(b) && stripLeadingZeros(a) === stripLeadingZeros(b)) return true;
    return false;
  }

  async function checkSheetAlreadySubmitted(nis) {
    if (!CBT_CONFIG.googleSheetId) return false;
    try {
      const url = 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(CBT_CONFIG.googleSheetId) + '/gviz/tq?tqx=out:json&_t=' + Date.now();
      const resp = await fetch(url, { method: 'GET', cache: 'no-store' });
      if (!resp.ok) return false;
      const text = await resp.text();
      const firstBrace = text.indexOf('{');
      const lastBrace = text.lastIndexOf('}');
      if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) return false;
      const json = JSON.parse(text.slice(firstBrace, lastBrace + 1));
      if (!json || !json.table || !Array.isArray(json.table.rows)) return false;

      const cols = Array.isArray(json.table.cols) ? json.table.cols : [];
      const nisColIndices = [];
      for (let c = 0; c < cols.length; c++) {
        const label = String((cols[c] && cols[c].label) || '').toLowerCase();
        if (
          label.indexOf('nomor ujian') !== -1 ||
          label.indexOf('no ujian') !== -1 ||
          label.indexOf('no. ujian') !== -1 ||
          label.indexOf('nomor peserta') !== -1 ||
          label.indexOf('no peserta') !== -1 ||
          label.indexOf('no. peserta') !== -1 ||
          label.indexOf('nis') !== -1 ||
          label.indexOf('nomor induk') !== -1 ||
          label.indexOf('no induk') !== -1 ||
          label.indexOf('no. induk') !== -1 ||
          label.indexOf('no absen') !== -1 ||
          label.indexOf('id siswa') !== -1
        ) {
          nisColIndices.push(c);
        }
      }

      const rows = json.table.rows;
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        if (!row || !Array.isArray(row.c)) continue;
        const cells = row.c;
        if (nisColIndices.length > 0) {
          for (let k = 0; k < nisColIndices.length; k++) {
            const cell = cells[nisColIndices[k]];
            if (!cell) continue;
            if (isNisMatch(cell.f, nis) || isNisMatch(cell.v, nis)) return true;
          }
        } else {
          for (let j = 0; j < cells.length; j++) {
            const colMeta = cols[j] || {};
            const colType = String(colMeta.type || '').toLowerCase();
            const colLabel = String(colMeta.label || '').toLowerCase();
            if (colType === 'datetime' || colLabel.indexOf('timestamp') !== -1 || colLabel.indexOf('waktu') !== -1 || colLabel.indexOf('score') !== -1 || colLabel.indexOf('skor') !== -1 || colLabel.indexOf('nilai') !== -1) {
              continue;
            }
            const cell = cells[j];
            if (!cell) continue;
            if (isNisMatch(cell.f, nis) || isNisMatch(cell.v, nis)) return true;
          }
        }
      }
      return false;
    } catch (e) {
      return false;
    }
  }`;

  if (mode === 'google-form') {
    return `<!-- ======================================================= -->
<!-- CBT MASTER - SCRIPT EMBED BLOGGER (GOOGLE FORM IFRAME)  -->
<!-- Mata Pelajaran: ${safeSubject} - ${safeTitle} -->
<!-- Token Ujian: ${exam.token} -->
<!-- Catatan: Aktifkan "Acak urutan pertanyaan" & bagi per bagian di Google Form -->
<!-- ======================================================= -->

<style>
${sharedHeadStyles}

  #cbt-exam-area {
    display: none;
    position: relative;
    width: 100%;
  }

  #cbt-exam-area iframe {
    width: 100%;
    height: calc(100dvh - 210px);
    min-height: 480px;
    border: none;
    background: #ffffff;
    display: block;
  }

  .cbt-footer-bar {
    padding: 14px 20px calc(24px + env(safe-area-inset-bottom, 0px)) 20px;
    background: #0f172a;
    border-top: 1px solid #334155;
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
  }

  .cbt-btn-exit {
    background: #dc2626;
    color: #fff;
    border: none;
    padding: 10px 20px;
    border-radius: 10px;
    font-weight: bold;
    cursor: pointer;
  }

  @media (max-width: 768px) {
    .cbt-shell { margin: 0; border-radius: 0; border: none; min-height: 100dvh; padding-bottom: calc(88px + env(safe-area-inset-bottom, 0px)); }
    .cbt-header { padding: 12px 16px; }
  }
</style>

<div id="cbt-container">
  <div class="cbt-shell">
    <div class="cbt-header">
      <div class="cbt-title">
        <h2>${safeTitle}</h2>
        <p>Mata Pelajaran: <b>${safeSubject}</b> | Kelas: <b>${safeClass}</b></p>
      </div>
      <div class="cbt-header-right">
        <button type="button" class="cbt-btn-fs-mini" id="btn-fs-mini" onclick="restoreFullscreen()">⛶ Layar Penuh</button>
        <div class="cbt-timer-box" id="timer-display">
          ⏳ <span id="time-remaining">${exam.durationMinutes}:00</span>
        </div>
      </div>
    </div>

    <div class="violation-banner" id="violation-alert">
      ⚠️ PERINGATAN: Anda terdeteksi membuka tab/window lain! Pelanggaran ke-<span id="violation-used">0</span> dari ${maxViolations} (Sisa: <span id="violation-count">${maxViolations}</span>)
    </div>

    <!-- Halaman Login Token Siswa -->
    <div id="cbt-login-screen">
      <h3 style="margin-top:0; color:#f8fafc;">PORTAL UJIAN SEKOLAH</h3>
      <p style="color:#94a3b8; font-size:0.9rem; margin-bottom:16px;">Masukkan Nama Lengkap, Nomor Ujian, dan Token Ujian yang diberikan oleh Pengawas/Guru.</p>
      <div id="cbt-login-notice" class="cbt-notice-box"></div>
      <div id="cbt-login-error" class="cbt-error-box"></div>
      <input type="text" id="student-name" placeholder="Nama Lengkap Siswa" required />
      <input type="text" id="student-id" placeholder="Nomor Ujian" required />
      <input type="text" id="exam-token-input" placeholder="MASUKKAN TOKEN" style="text-transform: uppercase; letter-spacing: 2px;" required />
      <button type="button" id="btn-start-exam" onclick="startCbtExam()">MULAI UJIAN SEKARANG</button>
    </div>

    <!-- Area Google Form -->
    <div id="cbt-exam-area">
      <iframe id="google-form-iframe" src="" allowfullscreen="true"></iframe>
      <div class="cbt-footer-bar">
        <span style="font-size:0.85rem; color:#94a3b8;">Sudah menekan tombol Kirim pada form? Tutup ujian untuk kembali ke login (1x submit).</span>
        <button type="button" class="cbt-btn-exit" onclick="finishAndExit()">Tutup Ujian &amp; Kembali ke Login</button>
      </div>
    </div>
  </div>
</div>

<!-- Overlay Pemulihan Layar Penuh (agar tombol navigasi tidak tertutup Back & Home HP) -->
<div class="cbt-fs-overlay" id="cbt-fs-overlay">
  <div class="cbt-fs-card">
    <h3 style="margin:0 0 8px 0; font-size:1.1rem;">Kembali ke Mode Layar Penuh</h3>
    <p style="margin:0; font-size:0.85rem; color:#cbd5e1; line-height:1.5;">
      Mode layar penuh terhenti saat Anda berpindah tab/window. Ketuk tombol di bawah untuk mengaktifkan kembali layar penuh agar tombol ujian tidak tertutup tombol Back &amp; Home HP.
    </p>
    <button type="button" class="cbt-fs-btn" onclick="restoreFullscreen()">⛶ Kembali ke Layar Penuh &amp; Lanjutkan</button>
    <button type="button" class="cbt-fs-skip" onclick="dismissFsOverlay()">Lanjutkan sementara tanpa layar penuh</button>
  </div>
</div>

<!-- Overlay Kunci Pelanggaran Tab — Menunggu Persetujuan / Penolakan Guru -->
<div class="cbt-vlock-overlay" id="cbt-vlock-overlay">
  <div class="cbt-vlock-card">
    <div id="cbt-vlock-pending">
      <span class="cbt-vlock-badge" id="cbt-vlock-badge">Pelanggaran Tab: ${maxViolations} / ${maxViolations}</span>
      <h3 style="margin:0 0 8px 0; font-size:1.1rem; color:#ffffff;">Ujian Dijeda — Menunggu Persetujuan Guru</h3>
      <p style="margin:0; font-size:0.84rem; color:#cbd5e1; line-height:1.5;">
        Batas pelanggaran membuka tab/window telah tercapai. Ujian <b>belum ditutup</b>. Panggil Guru/Pengawas untuk memasukkan kode persetujuan agar dapat melanjutkan ujian atau menolak &amp; menutup ujian.
      </p>
      <input type="password" id="cbt-teacher-pin" class="cbt-vlock-input" placeholder="Masukkan Kode Persetujuan Guru / Pengawas" />
      <div id="cbt-vlock-err" class="cbt-vlock-err"></div>
      <div class="cbt-vlock-actions">
        <button type="button" class="cbt-btn-approve" onclick="handleTeacherDecision('approve')">✓ Setujui Lanjut Ujian</button>
        <button type="button" class="cbt-btn-reject" onclick="handleTeacherDecision('reject')">✕ Tolak &amp; Tutup Ujian</button>
      </div>
    </div>
    <div id="cbt-vlock-approved" style="display:none;">
      <h3 style="margin:0 0 8px 0; font-size:1.15rem; color:#34d399;">Guru Menyetujui Anda Melanjutkan Ujian!</h3>
      <p style="margin:0; font-size:0.85rem; color:#cbd5e1; line-height:1.5;">
        Izin melanjutkan ujian telah disetujui oleh guru. Mohon tidak berpindah tab atau window lain lagi.
      </p>
      <button type="button" class="cbt-btn-continue" onclick="studentResumeAfterApproval()">▶ Lanjutkan Ujian</button>
    </div>
  </div>
</div>

<script>
  const CBT_CONFIG = {
    examId: ${serializeForScript(exam.id)},
    token: ${serializeForScript(exam.token)},
    durationMinutes: ${exam.durationMinutes},
    durationSeconds: ${exam.durationMinutes} * 60,
    googleFormUrl: ${serializeForScript(exam.googleFormUrl)},
    googleSheetId: ${serializeForScript(googleSheetId)},
    allowFullscreen: ${exam.antiCheat.fullscreen},
    detectTabSwitch: ${exam.antiCheat.detectTabSwitch},
    maxViolations: ${maxViolations},
    requireTeacherApprovalOnLimit: ${requireTeacherApprovalOnLimit},
    teacherUnlockHash: ${teacherUnlockHash},
    blockRightClick: ${exam.antiCheat.blockRightClick},
    blockCopy: ${exam.antiCheat.blockCopyPaste},
    keepAwake: ${exam.antiCheat.keepAwake}
  };

  let remainingTime = CBT_CONFIG.durationSeconds;
  let timerInterval = null;
  let violationCount = 0;
  let lastViolationAt = 0;
  let currentStudentId = '';
  let isViolationLocked = false;
  let antiCheatInitialized = false;

  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function showLoginError(msg) {
    const noticeEl = document.getElementById('cbt-login-notice');
    if (noticeEl) noticeEl.style.display = 'none';
    const el = document.getElementById('cbt-login-error');
    el.textContent = msg;
    el.style.display = 'block';
  }

  function showLoginNotice(msg) {
    const errEl = document.getElementById('cbt-login-error');
    if (errEl) errEl.style.display = 'none';
    const el = document.getElementById('cbt-login-notice');
    if (el) {
      el.textContent = msg;
      el.style.display = 'block';
    }
  }

${sharedSheetCheckScript}

  async function requestWakeLock() {
    if (CBT_CONFIG.keepAwake && 'wakeLock' in navigator) {
      try { await navigator.wakeLock.request('screen'); } catch (e) {}
    }
  }

  function updateFullscreenUi() {
    const isExamOpen = document.getElementById('cbt-exam-area').style.display === 'block';
    const isFs = Boolean(document.fullscreenElement);
    const miniBtn = document.getElementById('btn-fs-mini');
    if (miniBtn) {
      miniBtn.style.display = (CBT_CONFIG.allowFullscreen && isExamOpen && !isFs) ? 'inline-block' : 'none';
    }
    if (isFs) {
      document.getElementById('cbt-fs-overlay').style.display = 'none';
    }
  }

  function restoreFullscreen() {
    const docEl = document.documentElement;
    const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
    if (req) {
      Promise.resolve(req.call(docEl)).catch(function(){}).finally(function() {
        document.getElementById('cbt-fs-overlay').style.display = 'none';
        updateFullscreenUi();
      });
    } else {
      document.getElementById('cbt-fs-overlay').style.display = 'none';
    }
    requestWakeLock();
  }

  function dismissFsOverlay() {
    document.getElementById('cbt-fs-overlay').style.display = 'none';
    updateFullscreenUi();
  }

  async function startCbtExam() {
    const btn = document.getElementById('btn-start-exam');
    try {
      const name = document.getElementById('student-name').value.trim();
      const id = document.getElementById('student-id').value.trim();
      const tokenInput = document.getElementById('exam-token-input').value.trim().toUpperCase();

      if (!name || !id) {
        showLoginError('Mohon masukkan Nama Lengkap dan Nomor Ujian terlebih dahulu.');
        return;
      }
      if (tokenInput !== CBT_CONFIG.token.toUpperCase()) {
        showLoginError('Token Ujian salah! Silakan minta token yang benar kepada pengawas.');
        return;
      }

      const storageKey = 'cbt_done_' + CBT_CONFIG.examId + '_' + normalizeNisVal(id);
      let alreadyDone = false;
      try { alreadyDone = localStorage.getItem(storageKey) === '1'; } catch (e) {}
      if (alreadyDone) {
        showLoginError('Nomor Ujian ' + id + ' sudah pernah mengerjakan ujian ini. Setiap siswa hanya dapat mengikuti ujian 1 (satu) kali.');
        return;
      }

      if (CBT_CONFIG.googleSheetId) {
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Memeriksa data Google Sheets...';
        }
        const inSheets = await checkSheetAlreadySubmitted(id);
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'MULAI UJIAN SEKARANG';
        }
        if (inSheets) {
          try { localStorage.setItem(storageKey, '1'); } catch (e) {}
          showLoginError('Nomor Ujian ' + id + ' sudah tercatat mengirimkan jawaban di Google Form / Google Sheets. Anda tidak dapat mengikuti ujian lebih dari 1 kali.');
          return;
        }
      }

      currentStudentId = id;
      remainingTime = CBT_CONFIG.durationSeconds;
      violationCount = 0;
      lastViolationAt = 0;
      document.getElementById('time-remaining').textContent = String(CBT_CONFIG.durationMinutes).padStart(2, '0') + ':00';
      document.getElementById('timer-display').style.color = '#f59e0b';
      document.getElementById('violation-alert').style.display = 'none';
      document.getElementById('cbt-login-error').style.display = 'none';
      document.getElementById('cbt-login-notice').style.display = 'none';

      document.getElementById('cbt-login-screen').style.display = 'none';
      document.getElementById('cbt-exam-area').style.display = 'block';
      document.getElementById('google-form-iframe').src = CBT_CONFIG.googleFormUrl;

      if (CBT_CONFIG.allowFullscreen) {
        const docEl = document.documentElement;
        const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
        if (req) {
          Promise.resolve(req.call(docEl)).catch(function(){}).finally(updateFullscreenUi);
        }
      }

      requestWakeLock();
      startTimer();
      initAntiCheat();
    } catch (err) {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'MULAI UJIAN SEKARANG';
      }
      showLoginError('Terjadi kendala saat memulai ujian. Muat ulang halaman lalu coba lagi.');
    }
  }

  function closeExamToLogin(noticeMsg) {
    clearInterval(timerInterval);
    timerInterval = null;
    isViolationLocked = false;
    document.getElementById('cbt-vlock-overlay').style.display = 'none';
    document.getElementById('cbt-fs-overlay').style.display = 'none';
    document.getElementById('violation-alert').style.display = 'none';
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(function(){});
    }
    document.getElementById('google-form-iframe').src = '';
    document.getElementById('cbt-exam-area').style.display = 'none';
    document.getElementById('cbt-login-screen').style.display = 'block';

    currentStudentId = '';
    remainingTime = CBT_CONFIG.durationSeconds;
    violationCount = 0;
    lastViolationAt = 0;
    document.getElementById('time-remaining').textContent = String(CBT_CONFIG.durationMinutes).padStart(2, '0') + ':00';
    document.getElementById('timer-display').style.color = '#f59e0b';
    document.getElementById('student-name').value = '';
    document.getElementById('student-id').value = '';
    document.getElementById('exam-token-input').value = '';

    showLoginNotice(noticeMsg || 'Ujian telah ditutup dan kembali ke halaman login. Setiap Nomor Ujian hanya dapat mengikuti ujian 1 (satu) kali.');
    const container = document.getElementById('cbt-container');
    if (container) container.scrollTop = 0;
    updateFullscreenUi();
  }

  function finishAndExit() {
    if (currentStudentId) {
      try { localStorage.setItem('cbt_done_' + CBT_CONFIG.examId + '_' + normalizeNisVal(currentStudentId), '1'); } catch (e) {}
    }
    closeExamToLogin('Ujian telah ditutup dan sesi untuk Nomor Ujian sebelumnya telah dikunci (1 kali pengerjaan).');
  }

  function startTimer() {
    clearInterval(timerInterval);
    timerInterval = setInterval(function() {
      if (isViolationLocked) return;
      remainingTime--;
      const mins = Math.max(0, Math.floor(remainingTime / 60));
      const secs = Math.max(0, remainingTime % 60);
      document.getElementById('time-remaining').textContent =
        String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
      if (remainingTime <= 300) {
        document.getElementById('timer-display').style.color = '#ef4444';
      }
      if (remainingTime <= 0) {
        finishAndExit();
      }
    }, 1000);
  }

  function openViolationLockModal() {
    isViolationLocked = true;
    clearInterval(timerInterval);
    timerInterval = null;
    document.getElementById('cbt-fs-overlay').style.display = 'none';
    document.getElementById('cbt-vlock-badge').textContent = 'Pelanggaran Tab: ' + violationCount + ' / ' + CBT_CONFIG.maxViolations;
    document.getElementById('cbt-teacher-pin').value = '';
    document.getElementById('cbt-vlock-err').style.display = 'none';
    document.getElementById('cbt-vlock-pending').style.display = 'block';
    document.getElementById('cbt-vlock-approved').style.display = 'none';
    document.getElementById('cbt-vlock-overlay').style.display = 'flex';
  }

  function handleTeacherDecision(action) {
    const pinVal = document.getElementById('cbt-teacher-pin').value.trim().toUpperCase();
    const errEl = document.getElementById('cbt-vlock-err');
    const computed = hashSeed(CBT_CONFIG.examId + '::pin::' + pinVal);
    if (computed !== CBT_CONFIG.teacherUnlockHash) {
      errEl.textContent = 'Kode Persetujuan Guru salah! Periksa kode pada Dashboard Guru.';
      errEl.style.display = 'block';
      return;
    }
    errEl.style.display = 'none';
    if (action === 'approve') {
      document.getElementById('cbt-vlock-pending').style.display = 'none';
      document.getElementById('cbt-vlock-approved').style.display = 'block';
    } else {
      document.getElementById('cbt-vlock-overlay').style.display = 'none';
      isViolationLocked = false;
      finishAndExit();
    }
  }

  function studentResumeAfterApproval() {
    violationCount = 0;
    lastViolationAt = 0;
    isViolationLocked = false;
    document.getElementById('violation-alert').style.display = 'none';
    document.getElementById('cbt-vlock-overlay').style.display = 'none';
    startTimer();
    if (CBT_CONFIG.allowFullscreen) {
      restoreFullscreen();
    } else {
      requestWakeLock();
    }
  }

  function recordViolation() {
    if (!CBT_CONFIG.detectTabSwitch || isViolationLocked) return;
    if (document.getElementById('cbt-exam-area').style.display !== 'block') return;
    const now = Date.now();
    if (now - lastViolationAt < 1500) return;
    lastViolationAt = now;

    violationCount++;
    const remaining = Math.max(0, CBT_CONFIG.maxViolations - violationCount);
    document.getElementById('violation-used').textContent = String(violationCount);
    document.getElementById('violation-count').textContent = String(remaining);
    document.getElementById('violation-alert').style.display = 'block';
    if (violationCount >= CBT_CONFIG.maxViolations) {
      if (CBT_CONFIG.requireTeacherApprovalOnLimit) {
        openViolationLockModal();
      } else {
        finishAndExit();
      }
    }
  }

  function initAntiCheat() {
    if (antiCheatInitialized) return;
    antiCheatInitialized = true;

    window.addEventListener('beforeunload', function(e) {
      const isExamOpen = document.getElementById('cbt-exam-area').style.display === 'block';
      if (!isExamOpen) return;
      e.preventDefault();
      e.returnValue = '';
    });

    if (CBT_CONFIG.blockRightClick) {
      document.addEventListener('contextmenu', function(e) { e.preventDefault(); });
    }
    if (CBT_CONFIG.blockCopy) {
      document.addEventListener('copy', function(e) { e.preventDefault(); });
      document.addEventListener('paste', function(e) { e.preventDefault(); });
      document.addEventListener('cut', function(e) { e.preventDefault(); });
    }
    document.addEventListener('visibilitychange', function() {
      const isExamOpen = document.getElementById('cbt-exam-area').style.display === 'block';
      if (!isExamOpen) return;
      if (document.hidden) {
        recordViolation();
      } else {
        requestWakeLock();
        updateFullscreenUi();
        if (CBT_CONFIG.allowFullscreen && !document.fullscreenElement && !isViolationLocked) {
          document.getElementById('cbt-fs-overlay').style.display = 'flex';
        }
      }
    });
    window.addEventListener('blur', function() {
      setTimeout(function() {
        const activeTag = document.activeElement ? document.activeElement.tagName : '';
        if (!document.hasFocus() && activeTag !== 'IFRAME') {
          recordViolation();
        }
      }, 150);
    });
    document.addEventListener('fullscreenchange', function() {
      const isExamOpen = document.getElementById('cbt-exam-area').style.display === 'block';
      updateFullscreenUi();
      if (isExamOpen && CBT_CONFIG.allowFullscreen && !document.fullscreenElement && !isViolationLocked) {
        document.getElementById('cbt-fs-overlay').style.display = 'flex';
      }
    });
  }
</script>
`;
  }

  /* Default: CBT Native Mode (1 question per screen, Previous/Next buttons, deterministic per-student shuffle, Base64 embedded images, score & correct count after Submit, live Google Sheets 1x-submit check, Tutup Ujian back to Login) */
  return `<!-- ======================================================= -->
<!-- CBT MASTER - SCRIPT BLOGGER MODE CBT INTERAKTIF         -->
<!-- Fitur: Soal 1 per 1 (Sebelumnya/Berikutnya), Acak Nomor -->
<!-- per Siswa (Nomor Ujian), Gambar Tersemat Permanen, Nilai-->
<!-- Jumlah Benar Setelah Submit, Cek 1x Submit Google Sheets-->
<!-- & Tombol Tutup Ujian Kembali ke Login                   -->
<!-- Mata Pelajaran: ${safeSubject} - ${safeTitle} -->
<!-- Token Ujian: ${exam.token} -->
<!-- ======================================================= -->

<style>
${sharedHeadStyles}

  #cbt-exam-area, #cbt-result-screen {
    display: none;
    padding: 24px 24px calc(104px + env(safe-area-inset-bottom, 0px)) 24px;
  }

  .cbt-nav-panel {
    background: #0f172a;
    border: 1px solid #334155;
    border-radius: 12px;
    padding: 16px;
    margin-bottom: 20px;
  }

  .cbt-nav-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    margin-bottom: 12px;
    font-size: 0.85rem;
    color: #cbd5e1;
  }

  .cbt-progress-track {
    width: 100%;
    height: 8px;
    background: #1e293b;
    border-radius: 999px;
    overflow: hidden;
    margin-bottom: 14px;
  }

  .cbt-progress-fill {
    height: 100%;
    background: linear-gradient(90deg, #2563eb, #10b981);
    width: 0%;
    transition: width 0.25s ease;
  }

  .cbt-num-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .cbt-num-btn {
    width: 36px;
    height: 36px;
    border-radius: 8px;
    border: 1px solid #334155;
    background: #1e293b;
    color: #cbd5e1;
    font-weight: bold;
    font-size: 0.8rem;
    cursor: pointer;
  }

  .cbt-num-btn.answered {
    background: rgba(16, 185, 129, 0.2);
    border-color: #10b981;
    color: #6ee7b7;
  }

  .cbt-num-btn.active {
    background: #2563eb;
    border-color: #60a5fa;
    color: #ffffff;
  }

  .cbt-question-card {
    background: #0f172a;
    border: 1px solid #334155;
    border-radius: 14px;
    padding: 24px;
  }

  .cbt-q-badge {
    display: inline-block;
    background: #2563eb;
    color: #fff;
    padding: 4px 12px;
    border-radius: 8px;
    font-size: 0.8rem;
    font-weight: bold;
    margin-bottom: 14px;
  }

  .cbt-q-text {
    font-size: 1.05rem;
    line-height: 1.6;
    color: #f8fafc;
    margin: 0 0 20px 0;
  }

  .cbt-q-img-fallback {
    display: none;
    background: rgba(245, 158, 11, 0.12);
    border: 1px solid rgba(245, 158, 11, 0.35);
    color: #fcd34d;
    padding: 12px 14px;
    border-radius: 10px;
    font-size: 0.82rem;
    line-height: 1.45;
  }

  .cbt-option-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px 16px;
    margin-bottom: 10px;
    background: #1e293b;
    border: 1px solid #334155;
    border-radius: 10px;
    cursor: pointer;
    color: #e2e8f0;
    transition: all 0.15s ease;
  }

  .cbt-option-item.selected {
    background: rgba(37, 99, 235, 0.22);
    border-color: #3b82f6;
    color: #ffffff;
    font-weight: 600;
  }

  .cbt-opt-letter {
    width: 28px;
    height: 28px;
    border-radius: 6px;
    background: #334155;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-weight: bold;
    font-size: 0.8rem;
    flex-shrink: 0;
  }

  .cbt-option-item.selected .cbt-opt-letter {
    background: #2563eb;
    color: #ffffff;
  }

  .cbt-nav-actions {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 24px;
    margin-bottom: 24px;
    padding-top: 20px;
    border-top: 1px solid #334155;
  }

  .cbt-btn {
    padding: 12px 22px;
    border-radius: 10px;
    font-weight: bold;
    font-size: 0.9rem;
    cursor: pointer;
    border: none;
  }

  .cbt-btn-prev {
    background: #334155;
    color: #f8fafc;
  }

  .cbt-btn-prev:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .cbt-btn-next {
    background: #2563eb;
    color: #ffffff;
  }

  .cbt-btn-submit {
    background: #10b981;
    color: #ffffff;
  }

  .cbt-btn-exit {
    background: #2563eb;
    color: #ffffff;
    margin-top: 16px;
    padding: 14px 28px;
    font-size: 0.95rem;
  }

  .cbt-btn-exit:hover {
    background: #1d4ed8;
  }

  .cbt-btn-retry-sync {
    background: #334155;
    color: #e2e8f0;
    border: 1px solid #475569;
    margin-top: 10px;
    margin-left: 8px;
    padding: 12px 20px;
    font-size: 0.85rem;
    border-radius: 10px;
    font-weight: 700;
    cursor: pointer;
  }

  .cbt-submit-warn {
    display: none;
    background: rgba(245, 158, 11, 0.16);
    border: 1px solid rgba(245, 158, 11, 0.5);
    color: #fde68a;
    padding: 12px 14px;
    border-radius: 10px;
    font-size: 0.84rem;
    margin-top: 14px;
    line-height: 1.5;
  }

  .cbt-confirm-overlay {
    display: none;
    position: fixed;
    inset: 0;
    z-index: 1000001;
    background: rgba(2, 6, 23, 0.82);
    align-items: center;
    justify-content: center;
    padding: 18px;
  }

  .cbt-confirm-card {
    background: #1e293b;
    border: 1px solid #334155;
    border-radius: 16px;
    max-width: 440px;
    width: 100%;
    padding: 22px 20px;
    color: #f8fafc;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
  }

  .cbt-confirm-stats {
    background: #0f172a;
    border: 1px solid #334155;
    border-radius: 10px;
    padding: 12px 14px;
    margin: 14px 0;
    font-size: 0.88rem;
  }

  .cbt-confirm-row {
    display: flex;
    justify-content: space-between;
    padding: 4px 0;
  }

  .cbt-confirm-alert {
    display: none;
    border-radius: 10px;
    padding: 11px 13px;
    font-size: 0.82rem;
    line-height: 1.5;
    margin-bottom: 14px;
  }

  .cbt-confirm-alert-warn {
    background: rgba(245, 158, 11, 0.14);
    border: 1px solid rgba(245, 158, 11, 0.4);
    color: #fde68a;
  }

  .cbt-confirm-alert-err {
    background: rgba(239, 68, 68, 0.14);
    border: 1px solid rgba(239, 68, 68, 0.45);
    color: #fecaca;
  }

  .cbt-confirm-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    flex-wrap: wrap;
    margin-top: 14px;
  }

  .cbt-score-card {
    background: linear-gradient(135deg, rgba(16, 185, 129, 0.14), rgba(37, 99, 235, 0.16));
    border: 1px solid rgba(52, 211, 153, 0.45);
    border-radius: 14px;
    padding: 22px 18px;
    margin: 20px auto;
    max-width: 520px;
  }

  .cbt-score-label {
    font-size: 0.78rem;
    text-transform: uppercase;
    letter-spacing: 1px;
    color: #94a3b8;
    font-weight: 700;
  }

  .cbt-score-main {
    font-size: 2.4rem;
    font-weight: 800;
    color: #34d399;
    margin: 6px 0;
    line-height: 1.1;
  }

  .cbt-kkm-badge {
    display: inline-block;
    padding: 4px 12px;
    border-radius: 999px;
    font-size: 0.75rem;
    font-weight: 700;
    margin-bottom: 8px;
  }

  .cbt-kkm-pass {
    background: rgba(16, 185, 129, 0.22);
    color: #6ee7b7;
    border: 1px solid rgba(16, 185, 129, 0.5);
  }

  .cbt-kkm-retry {
    background: rgba(245, 158, 11, 0.2);
    color: #fcd34d;
    border: 1px solid rgba(245, 158, 11, 0.5);
  }

  .cbt-correct-summary {
    font-size: 0.95rem;
    color: #e2e8f0;
    font-weight: 600;
    margin-top: 6px;
  }

  .cbt-result-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 12px;
    margin: 20px 0;
    text-align: left;
  }

  .cbt-result-box {
    background: #0f172a;
    border: 1px solid #334155;
    padding: 14px;
    border-radius: 10px;
  }

  @media (max-width: 768px) {
    .cbt-shell { margin: 0; border-radius: 0; border: none; min-height: 100dvh; padding-bottom: calc(88px + env(safe-area-inset-bottom, 0px)); }
    .cbt-header { padding: 12px 16px; }
    #cbt-exam-area, #cbt-result-screen { padding: 14px 14px calc(112px + env(safe-area-inset-bottom, 0px)) 14px; }
    .cbt-question-card { padding: 16px; }
  }
</style>

<div id="cbt-container">
  <div class="cbt-shell">
    <div class="cbt-header">
      <div class="cbt-title">
        <h2>${safeTitle}</h2>
        <p id="cbt-student-meta">Mata Pelajaran: <b>${safeSubject}</b> | Kelas: <b>${safeClass}</b></p>
      </div>
      <div class="cbt-header-right">
        <button type="button" class="cbt-btn-fs-mini" id="btn-fs-mini" onclick="restoreFullscreen()">⛶ Layar Penuh</button>
        <div class="cbt-timer-box" id="timer-display">
          ⏳ <span id="time-remaining">${exam.durationMinutes}:00</span>
        </div>
      </div>
    </div>

    <div class="violation-banner" id="violation-alert">
      ⚠️ PERINGATAN: Anda terdeteksi membuka tab/window lain! Pelanggaran ke-<span id="violation-used">0</span> dari ${maxViolations} (Sisa: <span id="violation-count">${maxViolations}</span>)
    </div>

    <!-- Halaman Login Token Siswa -->
    <div id="cbt-login-screen">
      <h3 style="margin-top:0; color:#f8fafc;">PORTAL UJIAN SEKOLAH</h3>
      <p style="color:#94a3b8; font-size:0.9rem; margin-bottom:16px;">Soal tampil satu per satu &amp; nomor diacak unik per siswa. Jawaban hanya dapat disubmit 1 kali.</p>
      <div id="cbt-resume-box" class="cbt-resume-box">
        <div style="font-weight:700; color:#ffffff; font-size:0.9rem; margin-bottom:4px;">Sesi Ujian Sebelumnya Tersimpan</div>
        <div id="cbt-resume-info" style="font-size:0.82rem; color:#cbd5e1; line-height:1.45;"></div>
        <div class="cbt-resume-actions">
          <button type="button" class="cbt-resume-btn" onclick="resumeSavedExam()">▶ Lanjutkan Ujian</button>
          <button type="button" class="cbt-resume-discard" onclick="discardSavedSession()">Hapus Sesi</button>
        </div>
      </div>
      <div id="cbt-login-notice" class="cbt-notice-box"></div>
      <div id="cbt-login-error" class="cbt-error-box"></div>
      <input type="text" id="student-name" placeholder="Nama Lengkap Siswa" required />
      <input type="text" id="student-id" placeholder="Nomor Ujian" required />
      ${
        exam.identityFields?.classOptions && exam.identityFields.classOptions.length > 0
          ? `<select id="student-class" required>
        <option value="">-- Pilih Kelas --</option>
        ${exam.identityFields.classOptions
          .map(opt => `<option value="${escapeHtml(opt)}">${escapeHtml(opt.trim())}</option>`)
          .join('\n        ')}
      </select>`
          : `<input type="text" id="student-class" placeholder="Kelas (Contoh: XII IPA 1)" required />`
      }
      ${
        exam.collectsEmail
          ? `<input type="email" id="student-email" placeholder="Alamat Email Siswa (Wajib di Google Form)" required />`
          : ''
      }
      <input type="text" id="exam-token-input" placeholder="MASUKKAN TOKEN" style="text-transform: uppercase; letter-spacing: 2px;" required />
      <button type="button" id="btn-start-exam" onclick="startCbtExam()">MULAI UJIAN SEKARANG</button>
    </div>

    <!-- Area Soal CBT Satu per Satu -->
    <div id="cbt-exam-area">
      <div class="cbt-nav-panel">
        <div class="cbt-nav-top">
          <span id="cbt-q-counter" style="font-weight:bold; color:#60a5fa;">Soal 1 dari 1</span>
          <span id="cbt-q-answered">Terjawab: 0 / 0</span>
        </div>
        <div class="cbt-progress-track">
          <div class="cbt-progress-fill" id="cbt-progress-bar"></div>
        </div>
        <div class="cbt-num-grid" id="cbt-num-grid"></div>
      </div>

      <div class="cbt-question-card">
        <span class="cbt-q-badge" id="cbt-q-badge">Soal #1</span>
        <div id="cbt-q-image-wrap" style="display:none; margin-bottom:16px; text-align:center;">
          <img id="cbt-q-image" src="" alt="Gambar Soal" referrerpolicy="no-referrer" style="max-width:100%; max-height:360px; border-radius:10px; border:1px solid #334155; background:#ffffff;" />
          <div id="cbt-q-image-fallback" class="cbt-q-img-fallback">
            Gambar soal eksternal tidak dapat dimuat oleh browser. Mohon beri tahu guru/pengawas untuk menyematkan gambar di Dashboard Guru.
          </div>
        </div>
        <p class="cbt-q-text" id="cbt-q-text"></p>
        <div id="cbt-options-list"></div>

        <div id="cbt-submit-warn" class="cbt-submit-warn"></div>

        <div class="cbt-nav-actions">
          <button type="button" class="cbt-btn cbt-btn-prev" id="btn-prev" onclick="goPrevQuestion()">← Sebelumnya</button>
          <button type="button" class="cbt-btn cbt-btn-next" id="btn-next" onclick="goNextQuestion()">Berikutnya →</button>
          <button type="button" class="cbt-btn cbt-btn-submit" id="btn-submit" style="display:none;" onclick="openSubmitConfirmModal()">Selesai &amp; Kirim Jawaban (1x)</button>
        </div>
      </div>
    </div>

    <!-- Halaman Hasil Ujian & Tombol Tutup Ujian Kembali ke Login -->
    <div id="cbt-result-screen" style="text-align:center;">
      <h2 style="color:#34d399; margin-bottom:6px;">Ujian Selesai &amp; Berhasil Disubmit!</h2>
      <p id="res-sync-note" style="color:#94a3b8; font-size:0.9rem; margin-top:0;">Jawaban Anda telah dikunci (maksimal 1 kali pengerjaan).</p>

      <div class="cbt-score-card">
        <div id="res-score-title" class="cbt-score-label">NILAI HASIL UJIAN</div>
        <div id="res-score-main" class="cbt-score-main">0 / 100</div>
        <div id="res-kkm-badge" class="cbt-kkm-badge" style="display:none;"></div>
        <div id="res-correct-summary" class="cbt-correct-summary"></div>
      </div>

      <div class="cbt-result-grid">
        <div class="cbt-result-box">
          <div style="font-size:0.75rem; color:#94a3b8;">Nama Siswa</div>
          <div id="res-name" style="font-weight:bold; margin-top:4px;"></div>
        </div>
        <div class="cbt-result-box">
          <div style="font-size:0.75rem; color:#94a3b8;">Nomor Ujian</div>
          <div id="res-nis" style="font-weight:bold; margin-top:4px;"></div>
        </div>
        <div class="cbt-result-box">
          <div style="font-size:0.75rem; color:#94a3b8;">Kelas</div>
          <div id="res-class" style="font-weight:bold; margin-top:4px;"></div>
        </div>
        <div class="cbt-result-box">
          <div style="font-size:0.75rem; color:#94a3b8;">Pelanggaran Tab</div>
          <div id="res-violations" style="font-weight:bold; margin-top:4px;"></div>
        </div>
      </div>

      <div style="display:flex; justify-content:center; align-items:center; flex-wrap:wrap; gap:8px;">
        <button type="button" class="cbt-btn cbt-btn-exit" onclick="closeExamToLogin()">Tutup Ujian &amp; Kembali ke Login</button>
        <button type="button" class="cbt-btn-retry-sync" id="btn-retry-sync" style="display:none;" onclick="retryGoogleFormSubmit()">↻ Kirim Ulang ke Google Form</button>
      </div>
    </div>
  </div>
  <iframe name="cbt-gform-sink" id="cbt-gform-sink" style="display:none; width:0; height:0; border:0;" aria-hidden="true"></iframe>
  <iframe name="cbt-gsheet-sink" id="cbt-gsheet-sink" style="display:none; width:0; height:0; border:0;" aria-hidden="true"></iframe>
</div>

<!-- Overlay Pemulihan Layar Penuh (agar tombol Sebelumnya & Berikutnya tidak tertutup Back & Home HP) -->
<div class="cbt-fs-overlay" id="cbt-fs-overlay">
  <div class="cbt-fs-card">
    <h3 style="margin:0 0 8px 0; font-size:1.1rem;">Kembali ke Mode Layar Penuh</h3>
    <p style="margin:0; font-size:0.85rem; color:#cbd5e1; line-height:1.5;">
      Mode layar penuh terhenti saat Anda berpindah tab/window. Ketuk tombol di bawah agar layar kembali penuh dan tombol <b>Sebelumnya</b> / <b>Berikutnya</b> tidak tertutup tombol Back &amp; Home HP.
    </p>
    <button type="button" class="cbt-fs-btn" onclick="restoreFullscreen()">⛶ Kembali ke Layar Penuh &amp; Lanjutkan</button>
    <button type="button" class="cbt-fs-skip" onclick="dismissFsOverlay()">Lanjutkan sementara tanpa layar penuh</button>
  </div>
</div>

<!-- Overlay Kunci Pelanggaran Tab — Menunggu Persetujuan / Penolakan Guru -->
<div class="cbt-vlock-overlay" id="cbt-vlock-overlay">
  <div class="cbt-vlock-card">
    <div id="cbt-vlock-pending">
      <span class="cbt-vlock-badge" id="cbt-vlock-badge">Pelanggaran Tab: ${maxViolations} / ${maxViolations}</span>
      <h3 style="margin:0 0 8px 0; font-size:1.1rem; color:#ffffff;">Ujian Dijeda — Menunggu Persetujuan Guru</h3>
      <p style="margin:0; font-size:0.84rem; color:#cbd5e1; line-height:1.5;">
        Batas pelanggaran membuka tab/window telah tercapai. Ujian <b>belum disubmit</b> &amp; seluruh jawaban Anda tetap aman. Panggil Guru/Pengawas untuk menyetujui kelanjutan ujian atau menolak &amp; mengirim jawaban.
      </p>
      <input type="password" id="cbt-teacher-pin" class="cbt-vlock-input" placeholder="Masukkan Kode Persetujuan Guru / Pengawas" />
      <div id="cbt-vlock-err" class="cbt-vlock-err"></div>
      <div class="cbt-vlock-actions">
        <button type="button" class="cbt-btn-approve" onclick="handleTeacherDecision('approve')">✓ Setujui Lanjut Ujian</button>
        <button type="button" class="cbt-btn-reject" onclick="handleTeacherDecision('reject')">✕ Tolak &amp; Submit Jawaban</button>
      </div>
    </div>
    <div id="cbt-vlock-approved" style="display:none;">
      <h3 style="margin:0 0 8px 0; font-size:1.15rem; color:#34d399;">Guru Menyetujui Anda Melanjutkan Ujian!</h3>
      <p style="margin:0; font-size:0.85rem; color:#cbd5e1; line-height:1.5;">
        Permintaan Anda telah disetujui oleh guru. Jawaban sebelumnya tetap aman tersimpan. Mohon tidak berpindah tab atau aplikasi lain lagi.
      </p>
      <button type="button" class="cbt-btn-continue" onclick="studentResumeAfterApproval()">▶ Lanjutkan Ujian</button>
    </div>
  </div>
</div>

<!-- Overlay Konfirmasi Kirim Jawaban (seperti Simulator CBT) -->
<div class="cbt-confirm-overlay" id="cbt-confirm-overlay">
  <div class="cbt-confirm-card">
    <h3 style="margin:0 0 4px 0; font-size:1.1rem; color:#ffffff;">Konfirmasi Kirim Jawaban</h3>
    <p style="margin:0; font-size:0.82rem; color:#94a3b8;">Jawaban hanya dapat dikirimkan 1 (satu) kali.</p>
    <div class="cbt-confirm-stats">
      <div class="cbt-confirm-row">
        <span style="color:#94a3b8;">Total Soal</span>
        <strong id="cbt-cf-total">0 butir</strong>
      </div>
      <div class="cbt-confirm-row">
        <span style="color:#94a3b8;">Sudah Dijawab</span>
        <strong id="cbt-cf-answered" style="color:#34d399;">0 butir</strong>
      </div>
      <div class="cbt-confirm-row" id="cbt-cf-unanswered-row" style="display:none;">
        <span style="color:#94a3b8;">Belum Dijawab</span>
        <strong id="cbt-cf-unanswered" style="color:#fbbf24;">0 butir</strong>
      </div>
    </div>
    <div id="cbt-cf-alert" class="cbt-confirm-alert"></div>
    <div class="cbt-confirm-actions">
      <button type="button" class="cbt-btn cbt-btn-prev" id="cbt-cf-back" onclick="closeSubmitConfirmModal()">Kembali Cek Soal</button>
      <button type="button" class="cbt-btn cbt-btn-submit" id="cbt-cf-send" onclick="confirmAndSubmitCbt()">Ya, Kirim Sekarang</button>
    </div>
  </div>
</div>

<script>
  const CBT_CONFIG = {
    examId: ${serializeForScript(exam.id)},
    examTitle: ${serializeForScript(exam.title)},
    token: ${serializeForScript(exam.token)},
    subjectLabel: ${serializeForScript(exam.subject)},
    classLabel: ${serializeForScript(exam.className)},
    durationMinutes: ${exam.durationMinutes},
    durationSeconds: ${exam.durationMinutes} * 60,
    passingScore: ${passingScore},
    formActionUrl: ${serializeForScript(exam.formActionUrl || '')},
    googleSheetWebhookUrl: ${serializeForScript((exam.googleSheetWebhookUrl || '').trim())},
    collectsEmail: ${Boolean(exam.collectsEmail)},
    googleSheetId: ${serializeForScript(googleSheetId)},
    sectionCount: ${exam.sectionCount || 0},
    identityFields: ${serializeForScript(exam.identityFields || {})},
    allowFullscreen: ${exam.antiCheat.fullscreen},
    detectTabSwitch: ${exam.antiCheat.detectTabSwitch},
    maxViolations: ${maxViolations},
    requireTeacherApprovalOnLimit: ${requireTeacherApprovalOnLimit},
    teacherUnlockHash: ${teacherUnlockHash},
    blockRightClick: ${exam.antiCheat.blockRightClick},
    blockCopy: ${exam.antiCheat.blockCopyPaste},
    keepAwake: ${exam.antiCheat.keepAwake},
    shuffleQuestions: ${exam.antiCheat.shuffleQuestions},
    questions: ${serializedQuestions}
  };

  let remainingTime = CBT_CONFIG.durationSeconds;
  let examStartedAt = 0;
  let timerInterval = null;
  let violationCount = 0;
  let lastViolationAt = 0;
  let studentQuestions = [];
  let currentIndex = 0;
  let studentAnswers = {};
  let currentStudent = { name: '', id: '', className: '' };
  let isSubmitted = false;
  let isViolationLocked = false;
  let antiCheatInitialized = false;
  let cachedSavedSession = null;

  /* Deterministic Hash + Mulberry32 PRNG agar urutan soal unik per siswa (NIS) */
  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(a) {
    return function() {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleForStudent(list, examId, nis) {
    const arr = list.slice();
    const rand = mulberry32(hashSeed(examId + '::' + nis.trim().toLowerCase()));
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const temp = arr[i];
      arr[i] = arr[j];
      arr[j] = temp;
    }
    return arr;
  }

  function isAnswered(q) {
    const v = studentAnswers[q.id];
    if (v === undefined) return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === 'string') return v.trim().length > 0;
    return true;
  }

  function showLoginError(msg) {
    const noticeEl = document.getElementById('cbt-login-notice');
    if (noticeEl) noticeEl.style.display = 'none';
    const el = document.getElementById('cbt-login-error');
    el.textContent = msg;
    el.style.display = 'block';
  }

  function showLoginNotice(msg) {
    const errEl = document.getElementById('cbt-login-error');
    if (errEl) errEl.style.display = 'none';
    const el = document.getElementById('cbt-login-notice');
    if (el) {
      el.textContent = msg;
      el.style.display = 'block';
    }
  }

${sharedSheetCheckScript}

  async function requestWakeLock() {
    if (CBT_CONFIG.keepAwake && 'wakeLock' in navigator) {
      try { await navigator.wakeLock.request('screen'); } catch (e) {}
    }
  }

  function updateFullscreenUi() {
    const isExamOpen = !isSubmitted && document.getElementById('cbt-exam-area').style.display === 'block';
    const isFs = Boolean(document.fullscreenElement);
    const miniBtn = document.getElementById('btn-fs-mini');
    if (miniBtn) {
      miniBtn.style.display = (CBT_CONFIG.allowFullscreen && isExamOpen && !isFs) ? 'inline-block' : 'none';
    }
    if (isFs) {
      document.getElementById('cbt-fs-overlay').style.display = 'none';
    }
  }

  function restoreFullscreen() {
    const docEl = document.documentElement;
    const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
    if (req) {
      Promise.resolve(req.call(docEl)).catch(function(){}).finally(function() {
        document.getElementById('cbt-fs-overlay').style.display = 'none';
        updateFullscreenUi();
      });
    } else {
      document.getElementById('cbt-fs-overlay').style.display = 'none';
    }
    requestWakeLock();
  }

  function dismissFsOverlay() {
    document.getElementById('cbt-fs-overlay').style.display = 'none';
    updateFullscreenUi();
  }

  function getSessionStorageKey() {
    return 'cbt_session_' + CBT_CONFIG.examId;
  }

  function saveActiveSession() {
    if (isSubmitted || !currentStudent.id || !examStartedAt) return;
    try {
      const payload = {
        student: currentStudent,
        answers: studentAnswers,
        currentIndex: currentIndex,
        startedAt: examStartedAt,
        violationCount: violationCount,
        isLocked: isViolationLocked
      };
      localStorage.setItem(getSessionStorageKey(), JSON.stringify(payload));
    } catch (e) {}
  }

  function clearActiveSession() {
    cachedSavedSession = null;
    try { localStorage.removeItem(getSessionStorageKey()); } catch (e) {}
    const box = document.getElementById('cbt-resume-box');
    if (box) box.style.display = 'none';
  }

  function checkSavedSession() {
    const box = document.getElementById('cbt-resume-box');
    const info = document.getElementById('cbt-resume-info');
    if (!box || !info) return;
    cachedSavedSession = null;
    try {
      const raw = localStorage.getItem(getSessionStorageKey());
      if (!raw) {
        box.style.display = 'none';
        return;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.student || !parsed.student.id || !parsed.startedAt) {
        box.style.display = 'none';
        return;
      }
      const doneKey = 'cbt_done_' + CBT_CONFIG.examId + '_' + normalizeNisVal(parsed.student.id);
      if (localStorage.getItem(doneKey) === '1') {
        localStorage.removeItem(getSessionStorageKey());
        box.style.display = 'none';
        return;
      }
      cachedSavedSession = parsed;
      const savedAnsCount = parsed.answers && typeof parsed.answers === 'object' ? Object.keys(parsed.answers).length : 0;
      const elapsed = Math.max(0, Math.floor((Date.now() - parsed.startedAt) / 1000));
      const leftMins = Math.max(0, Math.ceil((CBT_CONFIG.durationSeconds - elapsed) / 60));
      info.textContent =
        parsed.student.name + ' (No. Ujian: ' + parsed.student.id + ') • Terakhir di Soal #' + ((parsed.currentIndex || 0) + 1) +
        ' • ' + savedAnsCount + ' jawaban tersimpan • Sisa waktu ~' + leftMins + ' menit.';
      box.style.display = 'block';
    } catch (e) {
      box.style.display = 'none';
    }
  }

  function discardSavedSession() {
    clearActiveSession();
  }

  function resumeSavedExam() {
    if (!cachedSavedSession || !cachedSavedSession.student || !cachedSavedSession.student.id) return;
    const saved = cachedSavedSession;
    currentStudent = {
      name: String(saved.student.name || ''),
      id: String(saved.student.id || ''),
      className: String(saved.student.className || ''),
      email: String(saved.student.email || '')
    };
    studentQuestions = CBT_CONFIG.shuffleQuestions
      ? shuffleForStudent(CBT_CONFIG.questions, CBT_CONFIG.examId, currentStudent.id)
      : CBT_CONFIG.questions.slice();
    currentIndex = Math.min(Math.max(0, Number(saved.currentIndex) || 0), Math.max(0, studentQuestions.length - 1));
    studentAnswers = saved.answers && typeof saved.answers === 'object' ? saved.answers : {};
    examStartedAt = Number(saved.startedAt) || Date.now();
    violationCount = Math.max(0, Number(saved.violationCount) || 0);
    isSubmitted = false;
    isViolationLocked = Boolean(saved.isLocked);

    const elapsedSec = Math.max(0, Math.floor((Date.now() - examStartedAt) / 1000));
    remainingTime = CBT_CONFIG.durationSeconds - elapsedSec;

    const packetCode = hashSeed(CBT_CONFIG.examId + '::' + currentStudent.id.toLowerCase()).toString(36).toUpperCase().slice(0, 4);
    document.getElementById('cbt-student-meta').textContent =
      'Siswa: ' + currentStudent.name + ' (No. Ujian: ' + currentStudent.id + ' - ' + currentStudent.className + ')' +
      (CBT_CONFIG.shuffleQuestions ? ' | Paket Acak: #' + packetCode : '');
    document.getElementById('cbt-login-error').style.display = 'none';
    document.getElementById('cbt-login-notice').style.display = 'none';
    document.getElementById('cbt-login-screen').style.display = 'none';
    document.getElementById('cbt-result-screen').style.display = 'none';
    document.getElementById('cbt-exam-area').style.display = 'block';

    if (remainingTime <= 0) {
      renderQuestion();
      submitCbtExam(true);
      return;
    }

    const mins = Math.max(0, Math.floor(remainingTime / 60));
    const secs = Math.max(0, remainingTime % 60);
    document.getElementById('time-remaining').textContent = String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
    document.getElementById('timer-display').style.color = remainingTime <= 300 ? '#ef4444' : '#f59e0b';

    if (violationCount > 0) {
      document.getElementById('violation-used').textContent = String(violationCount);
      document.getElementById('violation-count').textContent = String(Math.max(0, CBT_CONFIG.maxViolations - violationCount));
      document.getElementById('violation-alert').style.display = 'block';
    } else {
      document.getElementById('violation-alert').style.display = 'none';
    }

    renderQuestion();
    initAntiCheat();
    if (isViolationLocked) {
      openViolationLockModal();
    } else {
      if (CBT_CONFIG.allowFullscreen) {
        const docEl = document.documentElement;
        const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
        if (req) {
          Promise.resolve(req.call(docEl)).catch(function(){}).finally(updateFullscreenUi);
        }
      }
      requestWakeLock();
      startTimer();
    }
  }

  async function startCbtExam() {
    const btn = document.getElementById('btn-start-exam');
    try {
      const name = document.getElementById('student-name').value.trim();
      const id = document.getElementById('student-id').value.trim();
      const className = document.getElementById('student-class').value.trim();
      const emailEl = document.getElementById('student-email');
      const email = emailEl ? emailEl.value.trim() : '';
      const tokenInput = document.getElementById('exam-token-input').value.trim().toUpperCase();

      if (!name || !id || !className) {
        showLoginError('Mohon masukkan Nama Lengkap, Nomor Ujian, dan Kelas terlebih dahulu.');
        return;
      }
      if (CBT_CONFIG.collectsEmail && (!email || email.indexOf('@') === -1)) {
        showLoginError('Google Form ujian ini mewajibkan Alamat Email siswa yang valid.');
        return;
      }
      if (tokenInput !== CBT_CONFIG.token.toUpperCase()) {
        showLoginError('Token Ujian salah! Silakan minta token yang benar kepada pengawas.');
        return;
      }

      const storageKey = 'cbt_done_' + CBT_CONFIG.examId + '_' + normalizeNisVal(id);
      let alreadyDone = false;
      try { alreadyDone = localStorage.getItem(storageKey) === '1'; } catch (e) {}
      if (alreadyDone) {
        showLoginError('Nomor Ujian ' + id + ' sudah pernah mengirimkan jawaban untuk ujian ini. Setiap siswa hanya dapat mengikuti ujian 1 (satu) kali.');
        return;
      }

      if (!Array.isArray(CBT_CONFIG.questions) || CBT_CONFIG.questions.length === 0) {
        showLoginError('Belum ada butir soal pada ujian ini. Hubungi guru/pengawas.');
        return;
      }

      if (CBT_CONFIG.googleSheetId) {
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Memeriksa data Google Sheets...';
        }
        const inSheets = await checkSheetAlreadySubmitted(id);
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'MULAI UJIAN SEKARANG';
        }
        if (inSheets) {
          try { localStorage.setItem(storageKey, '1'); } catch (e) {}
          showLoginError('Nomor Ujian ' + id + ' sudah tercatat mengirimkan jawaban di Google Form / Google Sheets. Anda tidak dapat mengikuti ujian lebih dari 1 kali.');
          return;
        }
      }

      currentStudent = { name: name, id: id, className: className, email: email };
      studentQuestions = CBT_CONFIG.shuffleQuestions
        ? shuffleForStudent(CBT_CONFIG.questions, CBT_CONFIG.examId, id)
        : CBT_CONFIG.questions.slice();
      currentIndex = 0;
      studentAnswers = {};
      isSubmitted = false;
      isViolationLocked = false;
      examStartedAt = Date.now();
      remainingTime = CBT_CONFIG.durationSeconds;
      violationCount = 0;
      lastViolationAt = 0;

      document.getElementById('time-remaining').textContent = String(CBT_CONFIG.durationMinutes).padStart(2, '0') + ':00';
      document.getElementById('timer-display').style.color = '#f59e0b';
      document.getElementById('violation-alert').style.display = 'none';
      document.getElementById('cbt-login-error').style.display = 'none';
      document.getElementById('cbt-login-notice').style.display = 'none';

      const packetCode = hashSeed(CBT_CONFIG.examId + '::' + id.toLowerCase()).toString(36).toUpperCase().slice(0, 4);
      document.getElementById('cbt-student-meta').textContent =
        'Siswa: ' + name + ' (No. Ujian: ' + id + ' - ' + className + ')' +
        (CBT_CONFIG.shuffleQuestions ? ' | Paket Acak: #' + packetCode : '');

      document.getElementById('cbt-login-screen').style.display = 'none';
      document.getElementById('cbt-result-screen').style.display = 'none';
      document.getElementById('cbt-exam-area').style.display = 'block';

      if (CBT_CONFIG.allowFullscreen) {
        const docEl = document.documentElement;
        const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
        if (req) {
          Promise.resolve(req.call(docEl)).catch(function(){}).finally(updateFullscreenUi);
        }
      }

      saveActiveSession();
      renderQuestion();
      requestWakeLock();
      startTimer();
      initAntiCheat();
    } catch (err) {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'MULAI UJIAN SEKARANG';
      }
      showLoginError('Terjadi kendala saat memulai ujian. Muat ulang halaman lalu coba lagi.');
    }
  }

  function isSafeImageSrc(url) {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (trimmed.indexOf('https://') === 0) return true;
    const lower = trimmed.toLowerCase();
    const safePrefixes = [
      'data:image/png;base64,',
      'data:image/jpeg;base64,',
      'data:image/jpg;base64,',
      'data:image/webp;base64,',
      'data:image/gif;base64,',
      'data:image/bmp;base64,',
      'data:image/avif;base64,'
    ];
    for (let i = 0; i < safePrefixes.length; i++) {
      if (lower.indexOf(safePrefixes[i]) === 0) return true;
    }
    return false;
  }

  function renderQuestion() {
    const total = studentQuestions.length;
    const q = studentQuestions[currentIndex];
    if (!q) return;

    const answeredCount = studentQuestions.filter(isAnswered).length;

    document.getElementById('cbt-q-counter').textContent = 'Soal ' + (currentIndex + 1) + ' dari ' + total;
    document.getElementById('cbt-q-answered').textContent = 'Terjawab: ' + answeredCount + ' / ' + total;
    document.getElementById('cbt-progress-bar').style.width = (total > 0 ? Math.round((answeredCount / total) * 100) : 0) + '%';
    document.getElementById('cbt-q-badge').textContent = 'Soal #' + (currentIndex + 1) + (q.required ? ' • Wajib' : '');
    document.getElementById('cbt-q-text').textContent = q.text;

    const imgWrap = document.getElementById('cbt-q-image-wrap');
    const imgEl = document.getElementById('cbt-q-image');
    const imgFallback = document.getElementById('cbt-q-image-fallback');
    if (isSafeImageSrc(q.imageUrl)) {
      imgEl.onload = function() {
        imgEl.style.display = 'inline-block';
        if (imgFallback) imgFallback.style.display = 'none';
      };
      imgEl.onerror = function() {
        imgEl.style.display = 'none';
        if (imgFallback) imgFallback.style.display = 'block';
      };
      imgEl.style.display = 'inline-block';
      if (imgFallback) imgFallback.style.display = 'none';
      imgEl.referrerPolicy = 'no-referrer';
      imgEl.src = q.imageUrl;
      imgWrap.style.display = 'block';
    } else {
      imgEl.onload = null;
      imgEl.onerror = null;
      imgEl.src = '';
      imgEl.style.display = 'none';
      if (imgFallback) imgFallback.style.display = 'none';
      imgWrap.style.display = 'none';
    }

    /* Render nomor navigasi */
    const grid = document.getElementById('cbt-num-grid');
    grid.innerHTML = '';
    studentQuestions.forEach(function(item, idx) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = String(idx + 1);
      btn.className = 'cbt-num-btn' +
        (idx === currentIndex ? ' active' : (isAnswered(item) ? ' answered' : ''));
      btn.onclick = function() {
        currentIndex = idx;
        saveActiveSession();
        renderQuestion();
      };
      grid.appendChild(btn);
    });

    /* Render pilihan / input jawaban sesuai tipe soal Google Form */
    const optList = document.getElementById('cbt-options-list');
    optList.innerHTML = '';
    const opts = Array.isArray(q.options) ? q.options : [];
    const qType = q.type || (opts.length > 0 ? 'multiple_choice' : 'short_answer');

    if (qType === 'short_answer' || qType === 'paragraph') {
      const input = document.createElement(qType === 'paragraph' ? 'textarea' : 'input');
      if (qType === 'paragraph') input.rows = 4;
      else input.type = 'text';
      input.value = typeof studentAnswers[q.id] === 'string' ? studentAnswers[q.id] : '';
      input.placeholder = 'Ketik jawaban Anda di sini...';
      input.style.cssText = 'width:100%;padding:12px 14px;border-radius:10px;border:1px solid #475569;background:#1e293b;color:#fff;font-size:0.95rem;box-sizing:border-box;';
      input.oninput = function(e) {
        studentAnswers[q.id] = e.target.value;
        saveActiveSession();
      };
      optList.appendChild(input);
    } else if (qType === 'checkbox') {
      const selectedArr = Array.isArray(studentAnswers[q.id]) ? studentAnswers[q.id] : [];
      opts.forEach(function(optText, optIdx) {
        const isSelected = selectedArr.indexOf(optIdx) !== -1;
        const item = document.createElement('div');
        item.className = 'cbt-option-item' + (isSelected ? ' selected' : '');
        item.onclick = function() {
          const cur = Array.isArray(studentAnswers[q.id]) ? studentAnswers[q.id].slice() : [];
          const pos = cur.indexOf(optIdx);
          if (pos === -1) cur.push(optIdx);
          else cur.splice(pos, 1);
          studentAnswers[q.id] = cur;
          saveActiveSession();
          renderQuestion();
        };

        const letter = document.createElement('span');
        letter.className = 'cbt-opt-letter';
        letter.textContent = isSelected ? '✓' : String.fromCharCode(65 + optIdx);

        const label = document.createElement('span');
        label.textContent = optText;

        item.appendChild(letter);
        item.appendChild(label);
        optList.appendChild(item);
      });
    } else {
      opts.forEach(function(optText, optIdx) {
        const isSelected = studentAnswers[q.id] === optIdx;
        const item = document.createElement('div');
        item.className = 'cbt-option-item' + (isSelected ? ' selected' : '');
        item.onclick = function() {
          studentAnswers[q.id] = optIdx;
          saveActiveSession();
          renderQuestion();
        };

        const letter = document.createElement('span');
        letter.className = 'cbt-opt-letter';
        letter.textContent = String.fromCharCode(65 + optIdx);

        const label = document.createElement('span');
        label.textContent = optText;

        item.appendChild(letter);
        item.appendChild(label);
        optList.appendChild(item);
      });
    }

    /* Tombol Sebelumnya / Berikutnya / Kirim */
    document.getElementById('btn-prev').disabled = currentIndex === 0;
    const isLast = currentIndex === total - 1;
    document.getElementById('btn-next').style.display = isLast ? 'none' : 'inline-block';
    document.getElementById('btn-submit').style.display = isLast ? 'inline-block' : 'none';
  }

  function goPrevQuestion() {
    if (currentIndex > 0) {
      currentIndex--;
      saveActiveSession();
      renderQuestion();
    }
  }

  function goNextQuestion() {
    if (currentIndex < studentQuestions.length - 1) {
      currentIndex++;
      saveActiveSession();
      renderQuestion();
    }
  }

  let lastSubmittedPayload = null;
  let lastSheetPayload = null;

  function buildGoogleFormPayload(forceFillText) {
    const fields = [];
    fields.push(['fvv', '1']);
    const maxPage = Math.max(0, Number(CBT_CONFIG.sectionCount) || 0);
    if (maxPage > 0) {
      const pages = [];
      for (let p = 0; p <= maxPage; p++) pages.push(String(p));
      fields.push(['pageHistory', pages.join(',')]);
    }
    if (CBT_CONFIG.collectsEmail && currentStudent.email) {
      fields.push(['emailAddress', currentStudent.email]);
    }
    if (CBT_CONFIG.identityFields.nameEntryId) {
      fields.push([CBT_CONFIG.identityFields.nameEntryId, currentStudent.name]);
    }
    if (CBT_CONFIG.identityFields.nisEntryId) {
      fields.push([CBT_CONFIG.identityFields.nisEntryId, currentStudent.id]);
    }
    if (CBT_CONFIG.identityFields.classEntryId) {
      let exactClass = currentStudent.className;
      if (Array.isArray(CBT_CONFIG.identityFields.classOptions)) {
        const lowerCls = currentStudent.className.trim().toLowerCase();
        for (let c = 0; c < CBT_CONFIG.identityFields.classOptions.length; c++) {
          if (String(CBT_CONFIG.identityFields.classOptions[c]).trim().toLowerCase() === lowerCls) {
            exactClass = CBT_CONFIG.identityFields.classOptions[c];
            break;
          }
        }
      }
      fields.push([CBT_CONFIG.identityFields.classEntryId, exactClass]);
    }
    if (CBT_CONFIG.identityFields.tokenEntryId) {
      fields.push([CBT_CONFIG.identityFields.tokenEntryId, CBT_CONFIG.token]);
    }

    studentQuestions.forEach(function(q) {
      if (!q.entryId) return;
      const val = studentAnswers[q.id];
      const rawOpts = (Array.isArray(q.submitOptions) && q.submitOptions.length === (q.options || []).length)
        ? q.submitOptions
        : (q.options || []);
      if (val === undefined || val === '') {
        if (forceFillText && q.required && (q.type === 'short_answer' || q.type === 'paragraph')) {
          fields.push([q.entryId, '-']);
        }
        return;
      }
      if (q.type === 'checkbox' && Array.isArray(val)) {
        if (val.length > 0) {
          fields.push([q.entryId + '_sentinel', '']);
          val.forEach(function(idx) {
            if (rawOpts[idx] !== undefined) fields.push([q.entryId, rawOpts[idx]]);
          });
        }
      } else if (typeof val === 'number' && rawOpts[val] !== undefined) {
        fields.push([q.entryId, rawOpts[val]]);
      } else if (typeof val === 'string') {
        fields.push([q.entryId, val]);
      }
    });
    return fields;
  }

  function safeNativeFormSubmit(form) {
    try {
      HTMLFormElement.prototype.submit.call(form);
    } catch (err) {
      if (typeof form.submit === 'function') {
        form.submit();
      }
    }
  }

  function postPayloadViaHiddenForm(fields) {
    if (!CBT_CONFIG.formActionUrl) return;
    const syncNote = document.getElementById('res-sync-note');
    const retryBtn = document.getElementById('btn-retry-sync');
    const sink = document.getElementById('cbt-gform-sink');
    if (syncNote) {
      syncNote.style.color = '#fbbf24';
      syncNote.textContent = '⏳ Sedang mengirim jawaban ke Google Form & Google Sheets...';
    }

    let loadHandled = false;
    if (sink) {
      sink.onload = function() {
        if (loadHandled) return;
        loadHandled = true;
        if (syncNote) {
          syncNote.style.color = '#34d399';
          syncNote.textContent = CBT_CONFIG.googleSheetWebhookUrl
            ? '✓ Jawaban berhasil dikirim ke Google Form & Google Sheets (Apps Script aktif).'
            : '✓ Jawaban berhasil dikirim ke Google Form & Google Sheets (maksimal 1 kali pengerjaan).';
        }
        if (retryBtn) retryBtn.style.display = 'inline-block';
      };
    }

    const form = document.createElement('form');
    form.method = 'POST';
    form.action = CBT_CONFIG.formActionUrl;
    form.target = 'cbt-gform-sink';
    form.acceptCharset = 'UTF-8';
    form.style.display = 'none';

    for (let i = 0; i < fields.length; i++) {
      const inp = document.createElement('input');
      inp.type = 'hidden';
      inp.name = fields[i][0];
      inp.value = fields[i][1];
      form.appendChild(inp);
    }

    document.body.appendChild(form);
    safeNativeFormSubmit(form);
    setTimeout(function() {
      if (form.parentNode) form.parentNode.removeChild(form);
      if (!loadHandled && syncNote) {
        syncNote.style.color = '#94a3b8';
        syncNote.textContent = 'Permintaan pengiriman ke Google Form sudah diproses. Jika belum muncul di Google Sheets, klik "Kirim Ulang Jawaban".';
        if (retryBtn) retryBtn.style.display = 'inline-block';
      }
    }, 4500);
  }

  function postToGoogleSheetWebhook(payloadObj) {
    if (!CBT_CONFIG.googleSheetWebhookUrl || !payloadObj) return;
    const syncNote = document.getElementById('res-sync-note');
    const retryBtn = document.getElementById('btn-retry-sync');
    const sink = document.getElementById('cbt-gsheet-sink');
    let sheetHandled = false;

    if (sink && !CBT_CONFIG.formActionUrl) {
      sink.onload = function() {
        if (sheetHandled) return;
        sheetHandled = true;
        if (syncNote) {
          syncNote.style.color = '#34d399';
          syncNote.textContent = '✓ Hasil & nilai ujian berhasil dikirim langsung ke Google Sheets!';
        }
        if (retryBtn) retryBtn.style.display = 'inline-block';
      };
    }

    const form = document.createElement('form');
    form.method = 'POST';
    form.action = CBT_CONFIG.googleSheetWebhookUrl;
    form.target = 'cbt-gsheet-sink';
    form.acceptCharset = 'UTF-8';
    form.style.display = 'none';

    const inp = document.createElement('input');
    inp.type = 'hidden';
    inp.name = 'payload';
    inp.value = JSON.stringify(payloadObj);
    form.appendChild(inp);

    document.body.appendChild(form);
    safeNativeFormSubmit(form);
    setTimeout(function() {
      if (form.parentNode) form.parentNode.removeChild(form);
      if (!CBT_CONFIG.formActionUrl && !sheetHandled && syncNote) {
        syncNote.style.color = '#34d399';
        syncNote.textContent = '✓ Permintaan penyimpanan ke Google Sheets (Apps Script) telah dikirim.';
        if (retryBtn) retryBtn.style.display = 'inline-block';
      }
    }, 4500);
  }

  function retryGoogleFormSubmit() {
    try {
      if (lastSubmittedPayload && CBT_CONFIG.formActionUrl) {
        postPayloadViaHiddenForm(lastSubmittedPayload);
      }
    } catch (e) {}
    try {
      if (lastSheetPayload && CBT_CONFIG.googleSheetWebhookUrl) {
        postToGoogleSheetWebhook(lastSheetPayload);
      }
    } catch (e) {}
  }

  let pendingMissingReqIndex = -1;

  function openSubmitConfirmModal() {
    if (isSubmitted) return;
    const total = studentQuestions.length;
    const answered = studentQuestions.filter(isAnswered).length;
    const unanswered = Math.max(0, total - answered);
    const missingReqIndices = [];
    for (let i = 0; i < studentQuestions.length; i++) {
      if (studentQuestions[i].required && !isAnswered(studentQuestions[i])) {
        missingReqIndices.push(i);
      }
    }
    const blockedByRequired = Boolean(CBT_CONFIG.formActionUrl) && missingReqIndices.length > 0;
    pendingMissingReqIndex = blockedByRequired ? missingReqIndices[0] : -1;

    document.getElementById('cbt-cf-total').textContent = total + ' butir';
    document.getElementById('cbt-cf-answered').textContent = answered + ' butir';
    const unRow = document.getElementById('cbt-cf-unanswered-row');
    if (unanswered > 0) {
      unRow.style.display = 'flex';
      document.getElementById('cbt-cf-unanswered').textContent = unanswered + ' butir';
    } else {
      unRow.style.display = 'none';
    }

    const alertEl = document.getElementById('cbt-cf-alert');
    const backBtn = document.getElementById('cbt-cf-back');
    const sendBtn = document.getElementById('cbt-cf-send');

    if (blockedByRequired) {
      const nums = missingReqIndices.slice(0, 10).map(function(i) { return '#' + (i + 1); }).join(', ');
      alertEl.className = 'cbt-confirm-alert cbt-confirm-alert-err';
      alertEl.textContent =
        'Masih ada ' + missingReqIndices.length + ' soal wajib (*) yang belum dijawab (' + nums +
        (missingReqIndices.length > 10 ? ', ...' : '') +
        '). Google Form akan menolak penyimpanan jika soal wajib kosong. Lengkapi soal wajib terlebih dahulu.';
      alertEl.style.display = 'block';
      backBtn.textContent = 'Lompat ke Soal #' + (missingReqIndices[0] + 1);
      sendBtn.disabled = true;
      sendBtn.style.opacity = '0.45';
      sendBtn.style.cursor = 'not-allowed';
    } else if (unanswered > 0) {
      alertEl.className = 'cbt-confirm-alert cbt-confirm-alert-warn';
      alertEl.textContent = 'Masih ada ' + unanswered + ' soal yang belum dijawab. Pastikan Anda sudah yakin sebelum mengumpulkan.';
      alertEl.style.display = 'block';
      backBtn.textContent = 'Kembali Cek Soal';
      sendBtn.disabled = false;
      sendBtn.style.opacity = '1';
      sendBtn.style.cursor = 'pointer';
    } else {
      alertEl.style.display = 'none';
      backBtn.textContent = 'Kembali Cek Soal';
      sendBtn.disabled = false;
      sendBtn.style.opacity = '1';
      sendBtn.style.cursor = 'pointer';
    }

    document.getElementById('cbt-confirm-overlay').style.display = 'flex';
  }

  function closeSubmitConfirmModal() {
    document.getElementById('cbt-confirm-overlay').style.display = 'none';
    if (pendingMissingReqIndex >= 0) {
      currentIndex = pendingMissingReqIndex;
      pendingMissingReqIndex = -1;
      renderQuestion();
    }
  }

  function confirmAndSubmitCbt() {
    document.getElementById('cbt-confirm-overlay').style.display = 'none';
    submitCbtExam(false);
  }

  function submitCbtExam(forceSubmit) {
    if (isSubmitted) return;
    const warnEl = document.getElementById('cbt-submit-warn');
    const confirmOverlay = document.getElementById('cbt-confirm-overlay');
    if (confirmOverlay) confirmOverlay.style.display = 'none';

    if (!forceSubmit && CBT_CONFIG.formActionUrl) {
      const missingReqNums = [];
      let firstMissingIdx = -1;
      for (let i = 0; i < studentQuestions.length; i++) {
        if (studentQuestions[i].required && !isAnswered(studentQuestions[i])) {
          missingReqNums.push('#' + (i + 1));
          if (firstMissingIdx === -1) firstMissingIdx = i;
        }
      }
      if (missingReqNums.length > 0) {
        currentIndex = firstMissingIdx;
        renderQuestion();
        if (warnEl) {
          warnEl.textContent =
            'Masih ada ' + missingReqNums.length + ' soal wajib diisi yang belum dijawab (' +
            missingReqNums.slice(0, 8).join(', ') + (missingReqNums.length > 8 ? ', ...' : '') +
            '). Google Form akan menolak penyimpanan jika soal wajib kosong. Silakan jawab soal yang ditandai lalu kirim kembali.';
          warnEl.style.display = 'block';
        }
        return;
      }
    }

    if (warnEl) warnEl.style.display = 'none';
    isSubmitted = true;
    isViolationLocked = false;
    clearInterval(timerInterval);
    timerInterval = null;
    clearActiveSession();
    document.getElementById('cbt-vlock-overlay').style.display = 'none';

    function qHasKey(q) {
      if (q.type === 'checkbox') return Array.isArray(q.correctAnswers) && q.correctAnswers.length > 0;
      if (q.type === 'short_answer') return Array.isArray(q.correctAnswerTexts) && q.correctAnswerTexts.some(function(t) { return String(t || '').trim().length > 0; });
      if (q.type === 'paragraph') return false;
      return typeof q.correctAnswer === 'number' && q.correctAnswer >= 0;
    }

    function isQCorrect(q, ans) {
      if (ans === undefined || ans === null || ans === '') return false;
      if (q.type === 'checkbox') {
        if (!Array.isArray(q.correctAnswers) || !Array.isArray(ans)) return false;
        const exp = q.correctAnswers.slice().sort(function(a, b) { return a - b; });
        const act = ans.slice().sort(function(a, b) { return a - b; });
        if (exp.length !== act.length) return false;
        for (let i = 0; i < exp.length; i++) {
          if (exp[i] !== act[i]) return false;
        }
        return true;
      }
      if (q.type === 'short_answer') {
        if (!Array.isArray(q.correctAnswerTexts) || typeof ans !== 'string') return false;
        const norm = ans.trim().toLowerCase().replace(/\s+/g, ' ');
        if (!norm) return false;
        return q.correctAnswerTexts.some(function(t) {
          return String(t || '').trim().toLowerCase().replace(/\s+/g, ' ') === norm;
        });
      }
      return typeof q.correctAnswer === 'number' && q.correctAnswer >= 0 && ans === q.correctAnswer;
    }

    const graded = studentQuestions.filter(qHasKey);
    const answeredCount = studentQuestions.filter(isAnswered).length;
    let correct = 0;
    let earnedPts = 0;
    let totalPts = 0;
    graded.forEach(function(q) {
      const pts = typeof q.points === 'number' && q.points > 0 ? q.points : 1;
      totalPts += pts;
      if (isQCorrect(q, studentAnswers[q.id])) {
        correct++;
        earnedPts += pts;
      }
    });
    const computedScore = graded.length > 0
      ? (totalPts > 0 ? Math.round((earnedPts / totalPts) * 100) : Math.round((correct / graded.length) * 100))
      : 0;

    const storageKey = 'cbt_done_' + CBT_CONFIG.examId + '_' + normalizeNisVal(currentStudent.id);
    try { localStorage.setItem(storageKey, '1'); } catch (e) {}

    document.getElementById('res-name').textContent = currentStudent.name;
    document.getElementById('res-nis').textContent = currentStudent.id;
    document.getElementById('res-class').textContent = currentStudent.className;
    document.getElementById('res-violations').textContent = violationCount + ' kali';

    const scoreTitleEl = document.getElementById('res-score-title');
    const scoreMainEl = document.getElementById('res-score-main');
    const kkmBadgeEl = document.getElementById('res-kkm-badge');
    const correctSummaryEl = document.getElementById('res-correct-summary');

    if (graded.length > 0) {
      const passed = computedScore >= CBT_CONFIG.passingScore;
      scoreTitleEl.textContent = 'NILAI HASIL UJIAN';
      scoreMainEl.textContent = computedScore + ' / 100';
      scoreMainEl.style.color = passed ? '#34d399' : '#fbbf24';
      kkmBadgeEl.textContent = passed
        ? 'TUNTAS (KKM ' + CBT_CONFIG.passingScore + ')'
        : 'BELUM TUNTAS (KKM ' + CBT_CONFIG.passingScore + ')';
      kkmBadgeEl.className = 'cbt-kkm-badge ' + (passed ? 'cbt-kkm-pass' : 'cbt-kkm-retry');
      kkmBadgeEl.style.display = 'inline-block';
      correctSummaryEl.textContent =
        'Jawaban Benar: ' + correct + ' dari ' + graded.length + ' soal berkunci (Terjawab: ' + answeredCount + ' dari ' + studentQuestions.length + ' soal)';
    } else {
      scoreTitleEl.textContent = 'RINGKASAN PENGERJAAN';
      scoreMainEl.textContent = answeredCount + ' / ' + studentQuestions.length + ' Soal';
      scoreMainEl.style.color = '#60a5fa';
      kkmBadgeEl.style.display = 'none';
      correctSummaryEl.textContent = 'Jawaban berhasil direkam. Nilai akhir dihitung otomatis pada Google Form Quiz / Google Sheets guru.';
    }

    if (!CBT_CONFIG.formActionUrl && !CBT_CONFIG.googleSheetWebhookUrl) {
      const syncNote = document.getElementById('res-sync-note');
      if (syncNote) {
        syncNote.style.color = '#fbbf24';
        syncNote.textContent = 'Ujian ini belum terhubung ke URL Google Form atau Apps Script Google Sheets (jawaban hanya tersimpan lokal di browser).';
      }
    }

    /* Tampilkan layar hasil ujian terlebih dahulu agar tidak pernah macet */
    document.getElementById('cbt-fs-overlay').style.display = 'none';
    document.getElementById('cbt-exam-area').style.display = 'none';
    document.getElementById('cbt-result-screen').style.display = 'block';
    updateFullscreenUi();

    /* Kirim real-time ke Google Form (/formResponse) via native hidden form + iframe */
    try {
      if (CBT_CONFIG.formActionUrl) {
        lastSubmittedPayload = buildGoogleFormPayload(Boolean(forceSubmit));
        postPayloadViaHiddenForm(lastSubmittedPayload);
      } else {
        lastSubmittedPayload = null;
      }
    } catch (e) {}

    /* Kirim langsung ke Google Sheets via Web App Apps Script (jika dikonfigurasi) */
    try {
      if (CBT_CONFIG.googleSheetWebhookUrl) {
        const ansSummary = [];
        studentQuestions.forEach(function(q, idx) {
          const val = studentAnswers[q.id];
          const opts = q.options || [];
          let lbl = '-';
          if (Array.isArray(val)) {
            lbl = val.map(function(x) { return opts[x] !== undefined ? opts[x] : String(x); }).join(', ') || '-';
          } else if (typeof val === 'number' && opts[val] !== undefined) {
            lbl = opts[val];
          } else if (typeof val === 'string' && val.trim() !== '') {
            lbl = val.trim();
          }
          ansSummary.push((idx + 1) + '. ' + lbl);
        });
        lastSheetPayload = {
          examId: CBT_CONFIG.examId,
          examTitle: CBT_CONFIG.examTitle,
          studentName: currentStudent.name,
          studentId: currentStudent.id,
          studentClass: currentStudent.className,
          studentEmail: currentStudent.email || '',
          hasAnswerKeys: graded.length > 0,
          score: computedScore,
          correctCount: correct,
          gradedCount: graded.length,
          answeredCount: answeredCount,
          totalQuestions: studentQuestions.length,
          tabSwitches: violationCount,
          answersSummary: ansSummary.join(' | ')
        };
        postToGoogleSheetWebhook(lastSheetPayload);
      } else {
        lastSheetPayload = null;
      }
    } catch (e) {}
  }

  function closeExamToLogin() {
    clearInterval(timerInterval);
    timerInterval = null;
    isViolationLocked = false;
    clearActiveSession();
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(function(){});
    }
    const cfOverlay = document.getElementById('cbt-confirm-overlay');
    if (cfOverlay) cfOverlay.style.display = 'none';
    document.getElementById('cbt-vlock-overlay').style.display = 'none';
    document.getElementById('cbt-fs-overlay').style.display = 'none';
    document.getElementById('violation-alert').style.display = 'none';
    document.getElementById('cbt-exam-area').style.display = 'none';
    document.getElementById('cbt-result-screen').style.display = 'none';
    document.getElementById('cbt-login-screen').style.display = 'block';

    remainingTime = CBT_CONFIG.durationSeconds;
    examStartedAt = 0;
    violationCount = 0;
    lastViolationAt = 0;
    studentQuestions = [];
    currentIndex = 0;
    studentAnswers = {};
    currentStudent = { name: '', id: '', className: '' };
    isSubmitted = false;

    document.getElementById('time-remaining').textContent = String(CBT_CONFIG.durationMinutes).padStart(2, '0') + ':00';
    document.getElementById('timer-display').style.color = '#f59e0b';
    document.getElementById('cbt-student-meta').textContent =
      'Mata Pelajaran: ' + CBT_CONFIG.subjectLabel + ' | Kelas: ' + CBT_CONFIG.classLabel;

    document.getElementById('student-name').value = '';
    document.getElementById('student-id').value = '';
    document.getElementById('student-class').value = '';
    const emailEl = document.getElementById('student-email');
    if (emailEl) emailEl.value = '';
    document.getElementById('exam-token-input').value = '';
    const retryBtn = document.getElementById('btn-retry-sync');
    if (retryBtn) retryBtn.style.display = 'none';
    lastSubmittedPayload = null;

    showLoginNotice('Ujian telah ditutup & jawaban telah tersimpan. Halaman kembali ke login (setiap Nomor Ujian hanya dapat mengikuti ujian 1 kali).');
    checkSavedSession();
    const container = document.getElementById('cbt-container');
    if (container) container.scrollTop = 0;
    updateFullscreenUi();
  }

  function startTimer() {
    clearInterval(timerInterval);
    timerInterval = setInterval(function() {
      if (isViolationLocked) return;
      remainingTime--;
      const mins = Math.max(0, Math.floor(remainingTime / 60));
      const secs = Math.max(0, remainingTime % 60);
      document.getElementById('time-remaining').textContent =
        String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
      if (remainingTime <= 300) {
        document.getElementById('timer-display').style.color = '#ef4444';
      }
      if (remainingTime <= 0) {
        submitCbtExam(true);
      }
    }, 1000);
  }

  function openViolationLockModal() {
    isViolationLocked = true;
    clearInterval(timerInterval);
    timerInterval = null;
    saveActiveSession();
    document.getElementById('cbt-fs-overlay').style.display = 'none';
    document.getElementById('cbt-vlock-badge').textContent = 'Pelanggaran Tab: ' + violationCount + ' / ' + CBT_CONFIG.maxViolations;
    document.getElementById('cbt-teacher-pin').value = '';
    document.getElementById('cbt-vlock-err').style.display = 'none';
    document.getElementById('cbt-vlock-pending').style.display = 'block';
    document.getElementById('cbt-vlock-approved').style.display = 'none';
    document.getElementById('cbt-vlock-overlay').style.display = 'flex';
  }

  function handleTeacherDecision(action) {
    const pinVal = document.getElementById('cbt-teacher-pin').value.trim().toUpperCase();
    const errEl = document.getElementById('cbt-vlock-err');
    const computed = hashSeed(CBT_CONFIG.examId + '::pin::' + pinVal);
    if (computed !== CBT_CONFIG.teacherUnlockHash) {
      errEl.textContent = 'Kode Persetujuan Guru salah! Periksa kode pada Dashboard Guru.';
      errEl.style.display = 'block';
      return;
    }
    errEl.style.display = 'none';
    if (action === 'approve') {
      document.getElementById('cbt-vlock-pending').style.display = 'none';
      document.getElementById('cbt-vlock-approved').style.display = 'block';
    } else {
      document.getElementById('cbt-vlock-overlay').style.display = 'none';
      isViolationLocked = false;
      submitCbtExam(true);
    }
  }

  function studentResumeAfterApproval() {
    violationCount = 0;
    lastViolationAt = 0;
    isViolationLocked = false;
    document.getElementById('violation-alert').style.display = 'none';
    document.getElementById('cbt-vlock-overlay').style.display = 'none';
    saveActiveSession();
    startTimer();
    if (CBT_CONFIG.allowFullscreen) {
      restoreFullscreen();
    } else {
      requestWakeLock();
    }
  }

  function recordViolation() {
    if (!CBT_CONFIG.detectTabSwitch || isViolationLocked) return;
    if (isSubmitted || document.getElementById('cbt-exam-area').style.display !== 'block') return;
    const now = Date.now();
    if (now - lastViolationAt < 1500) return;
    lastViolationAt = now;

    violationCount++;
    const remaining = Math.max(0, CBT_CONFIG.maxViolations - violationCount);
    document.getElementById('violation-used').textContent = String(violationCount);
    document.getElementById('violation-count').textContent = String(remaining);
    document.getElementById('violation-alert').style.display = 'block';
    saveActiveSession();
    if (violationCount >= CBT_CONFIG.maxViolations) {
      if (CBT_CONFIG.requireTeacherApprovalOnLimit) {
        openViolationLockModal();
      } else {
        submitCbtExam(true);
      }
    }
  }

  function initAntiCheat() {
    if (antiCheatInitialized) return;
    antiCheatInitialized = true;

    window.addEventListener('beforeunload', function(e) {
      const isExamOpen = !isSubmitted && document.getElementById('cbt-exam-area').style.display === 'block';
      if (!isExamOpen) return;
      e.preventDefault();
      e.returnValue = '';
    });

    if (CBT_CONFIG.blockRightClick) {
      document.addEventListener('contextmenu', function(e) { e.preventDefault(); });
    }
    if (CBT_CONFIG.blockCopy) {
      document.addEventListener('copy', function(e) { e.preventDefault(); });
      document.addEventListener('paste', function(e) { e.preventDefault(); });
      document.addEventListener('cut', function(e) { e.preventDefault(); });
    }
    document.addEventListener('visibilitychange', function() {
      const isExamOpen = !isSubmitted && document.getElementById('cbt-exam-area').style.display === 'block';
      if (!isExamOpen) return;
      if (document.hidden) {
        recordViolation();
      } else {
        requestWakeLock();
        updateFullscreenUi();
        if (CBT_CONFIG.allowFullscreen && !document.fullscreenElement && !isViolationLocked) {
          document.getElementById('cbt-fs-overlay').style.display = 'flex';
        }
      }
    });
    window.addEventListener('blur', function() {
      setTimeout(function() {
        if (!document.hasFocus()) {
          recordViolation();
        }
      }, 150);
    });
    document.addEventListener('fullscreenchange', function() {
      const isExamOpen = !isSubmitted && document.getElementById('cbt-exam-area').style.display === 'block';
      updateFullscreenUi();
      if (isExamOpen && CBT_CONFIG.allowFullscreen && !document.fullscreenElement && !isViolationLocked) {
        document.getElementById('cbt-fs-overlay').style.display = 'flex';
      }
    });
  }

  checkSavedSession();
</script>
`;
}
