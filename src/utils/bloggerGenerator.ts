import { Exam } from '../types';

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
  const maxViolations = Math.min(3, Math.max(1, exam.antiCheat.maxTabSwitches || 3));
  const serializedQuestions = serializeForScript(exam.questions);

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

  #cbt-login-screen input {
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

  #cbt-exit-screen {
    display: none;
    padding: 50px 20px;
    text-align: center;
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
      <p style="color:#94a3b8; font-size:0.9rem; margin-bottom:16px;">Masukkan Nama Lengkap, NIS, dan Token Ujian yang diberikan oleh Pengawas/Guru.</p>
      <div id="cbt-login-error" class="cbt-error-box"></div>
      <input type="text" id="student-name" placeholder="Nama Lengkap Siswa" required />
      <input type="text" id="student-id" placeholder="Nomor Induk Siswa (NIS)" required />
      <input type="text" id="exam-token-input" placeholder="MASUKKAN TOKEN" style="text-transform: uppercase; letter-spacing: 2px;" required />
      <button type="button" onclick="startCbtExam()">MULAI UJIAN SEKARANG</button>
    </div>

    <!-- Area Google Form -->
    <div id="cbt-exam-area">
      <iframe id="google-form-iframe" src="" allowfullscreen="true"></iframe>
      <div class="cbt-footer-bar">
        <span style="font-size:0.85rem; color:#94a3b8;">Sudah menekan tombol Kirim pada form? Klik Keluar Ujian (1x submit).</span>
        <button class="cbt-btn-exit" onclick="finishAndExit()">Selesai &amp; Keluar Ujian</button>
      </div>
    </div>

    <!-- Halaman Keluar Ujian -->
    <div id="cbt-exit-screen">
      <h2 style="color:#34d399; margin-bottom:8px;">Ujian Telah Ditutup</h2>
      <p style="color:#94a3b8; font-size:0.95rem;">Terima kasih. Jawaban Anda telah direkam dan sesi ujian untuk NIS Anda telah dikunci (maksimal 1x pengerjaan).</p>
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

<script>
  const CBT_CONFIG = {
    examId: ${serializeForScript(exam.id)},
    token: ${serializeForScript(exam.token)},
    durationSeconds: ${exam.durationMinutes} * 60,
    googleFormUrl: ${serializeForScript(exam.googleFormUrl)},
    allowFullscreen: ${exam.antiCheat.fullscreen},
    detectTabSwitch: ${exam.antiCheat.detectTabSwitch},
    maxViolations: ${maxViolations},
    blockRightClick: ${exam.antiCheat.blockRightClick},
    blockCopy: ${exam.antiCheat.blockCopyPaste},
    keepAwake: ${exam.antiCheat.keepAwake}
  };

  let remainingTime = CBT_CONFIG.durationSeconds;
  let timerInterval = null;
  let violationCount = 0;
  let lastViolationAt = 0;
  let currentStudentId = '';
  let antiCheatInitialized = false;

  function showLoginError(msg) {
    const el = document.getElementById('cbt-login-error');
    el.innerText = msg;
    el.style.display = 'block';
  }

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

  function startCbtExam() {
    try {
      const name = document.getElementById('student-name').value.trim();
      const id = document.getElementById('student-id').value.trim();
      const tokenInput = document.getElementById('exam-token-input').value.trim().toUpperCase();

      if (!name || !id) {
        showLoginError('Mohon masukkan Nama Lengkap dan NIS terlebih dahulu.');
        return;
      }
      if (tokenInput !== CBT_CONFIG.token.toUpperCase()) {
        showLoginError('Token Ujian salah! Silakan minta token yang benar kepada pengawas.');
        return;
      }

      const storageKey = 'cbt_done_' + CBT_CONFIG.examId + '_' + id.toLowerCase();
      let alreadyDone = false;
      try { alreadyDone = localStorage.getItem(storageKey) === '1'; } catch (e) {}
      if (alreadyDone) {
        showLoginError('NIS ' + id + ' sudah pernah mengerjakan ujian ini. Setiap siswa hanya dapat submit 1 kali.');
        return;
      }

      currentStudentId = id;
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
      showLoginError('Terjadi kendala saat memulai ujian. Muat ulang halaman lalu coba lagi.');
    }
  }

  function finishAndExit() {
    clearInterval(timerInterval);
    document.getElementById('cbt-fs-overlay').style.display = 'none';
    if (currentStudentId) {
      localStorage.setItem('cbt_done_' + CBT_CONFIG.examId + '_' + currentStudentId.toLowerCase(), '1');
    }
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(function(){});
    }
    document.getElementById('cbt-exam-area').style.display = 'none';
    document.getElementById('cbt-exit-screen').style.display = 'block';
    updateFullscreenUi();
  }

  function startTimer() {
    timerInterval = setInterval(function() {
      remainingTime--;
      const mins = Math.floor(remainingTime / 60);
      const secs = remainingTime % 60;
      document.getElementById('time-remaining').innerText =
        String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
      if (remainingTime <= 300) {
        document.getElementById('timer-display').style.color = '#ef4444';
      }
      if (remainingTime <= 0) {
        finishAndExit();
      }
    }, 1000);
  }

  function recordViolation() {
    if (!CBT_CONFIG.detectTabSwitch) return;
    if (document.getElementById('cbt-exam-area').style.display !== 'block') return;
    const now = Date.now();
    if (now - lastViolationAt < 1500) return;
    lastViolationAt = now;

    violationCount++;
    const remaining = Math.max(0, CBT_CONFIG.maxViolations - violationCount);
    document.getElementById('violation-used').innerText = String(violationCount);
    document.getElementById('violation-count').innerText = String(remaining);
    document.getElementById('violation-alert').style.display = 'block';
    if (violationCount >= CBT_CONFIG.maxViolations) {
      finishAndExit();
    }
  }

  function initAntiCheat() {
    if (antiCheatInitialized) return;
    antiCheatInitialized = true;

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
        if (CBT_CONFIG.allowFullscreen && !document.fullscreenElement) {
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
      if (isExamOpen && CBT_CONFIG.allowFullscreen && !document.fullscreenElement) {
        document.getElementById('cbt-fs-overlay').style.display = 'flex';
      }
    });
  }
</script>
`;
  }

  // Default: CBT Native Mode (1 question per screen, Previous/Next buttons, deterministic per-student shuffle, 1x submit, Exit button)
  return `<!-- ======================================================= -->
<!-- CBT MASTER - SCRIPT BLOGGER MODE CBT INTERAKTIF         -->
<!-- Fitur: Soal 1 per 1 (Sebelumnya/Berikutnya), Acak Nomor -->
<!-- per Siswa (NIS), Fullscreen Tanpa Header/Sidebar,       -->
<!-- Submit 1x, Tombol Keluar Ujian, Timer & Anti-Curang     -->
<!-- Mata Pelajaran: ${safeSubject} - ${safeTitle} -->
<!-- Token Ujian: ${exam.token} -->
<!-- ======================================================= -->

<style>
${sharedHeadStyles}

  #cbt-exam-area, #cbt-result-screen, #cbt-exit-screen {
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
    background: #dc2626;
    color: #ffffff;
    margin-top: 20px;
  }

  .cbt-result-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 12px;
    margin: 24px 0;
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
    #cbt-exam-area, #cbt-result-screen, #cbt-exit-screen { padding: 14px 14px calc(112px + env(safe-area-inset-bottom, 0px)) 14px; }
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
      <div id="cbt-login-error" class="cbt-error-box"></div>
      <input type="text" id="student-name" placeholder="Nama Lengkap Siswa" required />
      <input type="text" id="student-id" placeholder="Nomor Induk Siswa (NIS)" required />
      <input type="text" id="student-class" placeholder="Kelas (Contoh: XII IPA 1)" required />
      <input type="text" id="exam-token-input" placeholder="MASUKKAN TOKEN" style="text-transform: uppercase; letter-spacing: 2px;" required />
      <button type="button" onclick="startCbtExam()">MULAI UJIAN SEKARANG</button>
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
        <div id="cbt-q-image-wrap" style="display:none; margin-bottom:14px; text-align:center;">
          <img id="cbt-q-image" src="" alt="Gambar Soal" referrerpolicy="no-referrer" style="max-width:100%; max-height:320px; border-radius:10px; border:1px solid #334155;" />
        </div>
        <p class="cbt-q-text" id="cbt-q-text"></p>
        <div id="cbt-options-list"></div>

        <div class="cbt-nav-actions">
          <button type="button" class="cbt-btn cbt-btn-prev" id="btn-prev" onclick="goPrevQuestion()">← Sebelumnya</button>
          <button type="button" class="cbt-btn cbt-btn-next" id="btn-next" onclick="goNextQuestion()">Berikutnya →</button>
          <button type="button" class="cbt-btn cbt-btn-submit" id="btn-submit" style="display:none;" onclick="submitCbtExam()">Selesai &amp; Kirim Jawaban (1x)</button>
        </div>
      </div>
    </div>

    <!-- Halaman Hasil & Tombol Keluar Ujian -->
    <div id="cbt-result-screen" style="text-align:center;">
      <h2 style="color:#34d399; margin-bottom:6px;">Ujian Selesai &amp; Berhasil Disubmit!</h2>
      <p id="res-sync-note" style="color:#94a3b8; font-size:0.9rem;">Jawaban Anda telah dikunci (1 kali pengerjaan).</p>
      <div class="cbt-result-grid">
        <div class="cbt-result-box">
          <div style="font-size:0.75rem; color:#94a3b8;">Nama Siswa</div>
          <div id="res-name" style="font-weight:bold; margin-top:4px;"></div>
        </div>
        <div class="cbt-result-box">
          <div style="font-size:0.75rem; color:#94a3b8;">NIS</div>
          <div id="res-nis" style="font-weight:bold; margin-top:4px;"></div>
        </div>
        <div class="cbt-result-box">
          <div id="res-score-label" style="font-size:0.75rem; color:#94a3b8;">Nilai Akhir</div>
          <div id="res-score" style="font-weight:bold; font-size:1.15rem; color:#34d399; margin-top:4px;"></div>
        </div>
        <div class="cbt-result-box">
          <div style="font-size:0.75rem; color:#94a3b8;">Pelanggaran Tab</div>
          <div id="res-violations" style="font-weight:bold; margin-top:4px;"></div>
        </div>
      </div>
      <button type="button" class="cbt-btn cbt-btn-exit" onclick="exitCbtExam()">Keluar Ujian</button>
    </div>

    <!-- Halaman Keluar -->
    <div id="cbt-exit-screen" style="text-align:center; padding: 48px 20px;">
      <h2 style="color:#60a5fa; margin-bottom:8px;">Ujian Telah Ditutup</h2>
      <p style="color:#94a3b8; font-size:0.95rem;">Terima kasih telah mengikuti ujian. Anda sekarang dapat menutup halaman browser ini.</p>
    </div>
  </div>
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

<script>
  const CBT_CONFIG = {
    examId: ${serializeForScript(exam.id)},
    token: ${serializeForScript(exam.token)},
    durationSeconds: ${exam.durationMinutes} * 60,
    formActionUrl: ${serializeForScript(exam.formActionUrl || '')},
    sectionCount: ${exam.sectionCount || 0},
    identityFields: ${serializeForScript(exam.identityFields || {})},
    allowFullscreen: ${exam.antiCheat.fullscreen},
    detectTabSwitch: ${exam.antiCheat.detectTabSwitch},
    maxViolations: ${maxViolations},
    blockRightClick: ${exam.antiCheat.blockRightClick},
    blockCopy: ${exam.antiCheat.blockCopyPaste},
    keepAwake: ${exam.antiCheat.keepAwake},
    shuffleQuestions: ${exam.antiCheat.shuffleQuestions},
    questions: ${serializedQuestions}
  };

  let remainingTime = CBT_CONFIG.durationSeconds;
  let timerInterval = null;
  let violationCount = 0;
  let lastViolationAt = 0;
  let studentQuestions = [];
  let currentIndex = 0;
  let studentAnswers = {};
  let currentStudent = { name: '', id: '', className: '' };
  let isSubmitted = false;
  let antiCheatInitialized = false;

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
    const el = document.getElementById('cbt-login-error');
    el.textContent = msg;
    el.style.display = 'block';
  }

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

  function startCbtExam() {
    try {
      const name = document.getElementById('student-name').value.trim();
      const id = document.getElementById('student-id').value.trim();
      const className = document.getElementById('student-class').value.trim();
      const tokenInput = document.getElementById('exam-token-input').value.trim().toUpperCase();

      if (!name || !id || !className) {
        showLoginError('Mohon masukkan Nama Lengkap, NIS, dan Kelas terlebih dahulu.');
        return;
      }
      if (tokenInput !== CBT_CONFIG.token.toUpperCase()) {
        showLoginError('Token Ujian salah! Silakan minta token yang benar kepada pengawas.');
        return;
      }

      const storageKey = 'cbt_done_' + CBT_CONFIG.examId + '_' + id.toLowerCase();
      let alreadyDone = false;
      try { alreadyDone = localStorage.getItem(storageKey) === '1'; } catch (e) {}
      if (alreadyDone) {
        showLoginError('NIS ' + id + ' sudah pernah mengirimkan jawaban untuk ujian ini. Setiap siswa hanya dapat submit 1 kali.');
        return;
      }

      if (!Array.isArray(CBT_CONFIG.questions) || CBT_CONFIG.questions.length === 0) {
        showLoginError('Belum ada butir soal pada ujian ini. Hubungi guru/pengawas.');
        return;
      }

      currentStudent = { name: name, id: id, className: className };
      studentQuestions = CBT_CONFIG.shuffleQuestions
        ? shuffleForStudent(CBT_CONFIG.questions, CBT_CONFIG.examId, id)
        : CBT_CONFIG.questions.slice();
      currentIndex = 0;
      studentAnswers = {};

      const packetCode = hashSeed(CBT_CONFIG.examId + '::' + id.toLowerCase()).toString(36).toUpperCase().slice(0, 4);
      document.getElementById('cbt-student-meta').textContent =
        'Siswa: ' + name + ' (NIS: ' + id + ' - ' + className + ')' +
        (CBT_CONFIG.shuffleQuestions ? ' | Paket Acak: #' + packetCode : '');

      document.getElementById('cbt-login-screen').style.display = 'none';
      document.getElementById('cbt-exam-area').style.display = 'block';

      if (CBT_CONFIG.allowFullscreen) {
        const docEl = document.documentElement;
        const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
        if (req) {
          Promise.resolve(req.call(docEl)).catch(function(){}).finally(updateFullscreenUi);
        }
      }

      renderQuestion();
      requestWakeLock();
      startTimer();
      initAntiCheat();
    } catch (err) {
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
    document.getElementById('cbt-q-badge').textContent = 'Soal #' + (currentIndex + 1);
    document.getElementById('cbt-q-text').textContent = q.text;

    const imgWrap = document.getElementById('cbt-q-image-wrap');
    const imgEl = document.getElementById('cbt-q-image');
    if (isSafeImageSrc(q.imageUrl)) {
      imgEl.referrerPolicy = 'no-referrer';
      imgEl.src = q.imageUrl;
      imgWrap.style.display = 'block';
    } else {
      imgEl.src = '';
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
      renderQuestion();
    }
  }

  function goNextQuestion() {
    if (currentIndex < studentQuestions.length - 1) {
      currentIndex++;
      renderQuestion();
    }
  }

  function submitCbtExam() {
    if (isSubmitted) return;
    isSubmitted = true;
    clearInterval(timerInterval);

    /* Kirim real-time ke Google Form (/formResponse) -> Google Sheets jika tertaut */
    if (CBT_CONFIG.formActionUrl) {
      const formData = new URLSearchParams();
      formData.append('fvv', '1');
      if (CBT_CONFIG.sectionCount > 0) {
        const pages = [];
        for (let p = 0; p <= CBT_CONFIG.sectionCount; p++) pages.push(String(p));
        formData.append('pageHistory', pages.join(','));
      }
      if (CBT_CONFIG.identityFields.nameEntryId) {
        formData.append(CBT_CONFIG.identityFields.nameEntryId, currentStudent.name);
      }
      if (CBT_CONFIG.identityFields.nisEntryId) {
        formData.append(CBT_CONFIG.identityFields.nisEntryId, currentStudent.id);
      }
      if (CBT_CONFIG.identityFields.classEntryId) {
        formData.append(CBT_CONFIG.identityFields.classEntryId, currentStudent.className);
      }
      if (CBT_CONFIG.identityFields.tokenEntryId) {
        formData.append(CBT_CONFIG.identityFields.tokenEntryId, CBT_CONFIG.token);
      }
      studentQuestions.forEach(function(q) {
        if (!q.entryId) return;
        const val = studentAnswers[q.id];
        if (val === undefined || val === '') return;
        if (Array.isArray(val)) {
          val.forEach(function(idx) {
            if (q.options && q.options[idx] !== undefined) formData.append(q.entryId, q.options[idx]);
          });
        } else if (typeof val === 'number' && q.options && q.options[val] !== undefined) {
          formData.append(q.entryId, q.options[val]);
        } else if (typeof val === 'string') {
          formData.append(q.entryId, val);
        }
      });

      fetch(CBT_CONFIG.formActionUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString()
      }).catch(function(){});
    }

    const graded = studentQuestions.filter(function(q) { return q.correctAnswer >= 0; });
    const answeredCount = studentQuestions.filter(isAnswered).length;
    let correct = 0;
    graded.forEach(function(q) {
      if (studentAnswers[q.id] === q.correctAnswer) correct++;
    });

    const storageKey = 'cbt_done_' + CBT_CONFIG.examId + '_' + currentStudent.id.toLowerCase();
    try { localStorage.setItem(storageKey, '1'); } catch (e) {}

    document.getElementById('res-name').textContent = currentStudent.name;
    document.getElementById('res-nis').textContent = currentStudent.id;
    if (graded.length > 0) {
      const score = Math.round((correct / graded.length) * 100);
      document.getElementById('res-score-label').textContent = 'Nilai Akhir';
      document.getElementById('res-score').textContent = score + ' / 100';
    } else {
      document.getElementById('res-score-label').textContent = 'Terjawab';
      document.getElementById('res-score').textContent = answeredCount + ' / ' + studentQuestions.length + ' (Dinilai di Quiz)';
    }
    if (CBT_CONFIG.formActionUrl) {
      document.getElementById('res-sync-note').textContent = 'Jawaban Anda telah dikirim real-time ke Google Form & Google Sheets (maksimal 1x pengerjaan).';
    }
    document.getElementById('res-violations').textContent = violationCount + ' kali';

    document.getElementById('cbt-fs-overlay').style.display = 'none';
    document.getElementById('cbt-exam-area').style.display = 'none';
    document.getElementById('cbt-result-screen').style.display = 'block';
    updateFullscreenUi();
  }

  function exitCbtExam() {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(function(){});
    }
    document.getElementById('cbt-result-screen').style.display = 'none';
    document.getElementById('cbt-exit-screen').style.display = 'block';
  }

  function startTimer() {
    timerInterval = setInterval(function() {
      remainingTime--;
      const mins = Math.floor(remainingTime / 60);
      const secs = remainingTime % 60;
      document.getElementById('time-remaining').innerText =
        String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
      if (remainingTime <= 300) {
        document.getElementById('timer-display').style.color = '#ef4444';
      }
      if (remainingTime <= 0) {
        submitCbtExam();
      }
    }, 1000);
  }

  function recordViolation() {
    if (!CBT_CONFIG.detectTabSwitch) return;
    if (isSubmitted || document.getElementById('cbt-exam-area').style.display !== 'block') return;
    const now = Date.now();
    if (now - lastViolationAt < 1500) return;
    lastViolationAt = now;

    violationCount++;
    const remaining = Math.max(0, CBT_CONFIG.maxViolations - violationCount);
    document.getElementById('violation-used').innerText = String(violationCount);
    document.getElementById('violation-count').innerText = String(remaining);
    document.getElementById('violation-alert').style.display = 'block';
    if (violationCount >= CBT_CONFIG.maxViolations) {
      submitCbtExam();
    }
  }

  function initAntiCheat() {
    if (antiCheatInitialized) return;
    antiCheatInitialized = true;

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
        if (CBT_CONFIG.allowFullscreen && !document.fullscreenElement) {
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
      if (isExamOpen && CBT_CONFIG.allowFullscreen && !document.fullscreenElement) {
        document.getElementById('cbt-fs-overlay').style.display = 'flex';
      }
    });
  }
</script>
`;
}
