import React, { useState, useEffect, useCallback } from 'react';
import { User } from 'firebase/auth';
import { Exam, Question, ViolationApprovalRequest } from '../types';
import {
  checkGoogleFormSubmitReadiness,
  checkStudentSubmissionInGoogleSheet,
  extractGoogleFormEditId,
  fetchQuestionsAndKeysFromGoogleFormsApi,
  fetchQuestionsFromGoogleForm,
  getDisplayImageUrl,
  GOOGLE_APPS_SCRIPT_TEMPLATE,
  inlineQuestionImage,
  normalizeDriveImageUrl,
  testGoogleSheetWebhook,
} from '../utils/googleFormApi';
import {
  clearWorkspaceAccessToken,
  getWorkspaceAccessToken,
  initGoogleWorkspaceAuth,
  signInWithGoogleForForms,
  signOutGoogleWorkspace,
} from '../utils/googleWorkspaceAuth';
import { questionHasAnswerKey } from '../utils/examScoring';
import {
  decideViolationApprovalRequest,
  deleteViolationApprovalRequest,
  fetchViolationApprovalRequests,
} from '../utils/violationApprovalApi';
import { Plus, Trash2, Code, Play, CheckCircle2, Clock, Key, ExternalLink, Sparkles, DownloadCloud, Loader2, AlertTriangle, RefreshCw, ImagePlus, X, ShieldCheck, Lock, XCircle, LogOut, Copy, Check } from 'lucide-react';

interface TeacherDashboardProps {
  exams: Exam[];
  setExams: React.Dispatch<React.SetStateAction<Exam[]>>;
  onSelectExamForGenerator: (exam: Exam) => void;
  onSelectExamForSimulator: (exam: Exam) => void;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  exams,
  setExams,
  onSelectExamForGenerator,
  onSelectExamForSimulator,
}) => {
  const [selectedExamId, setSelectedExamId] = useState<string>(exams[0]?.id || '');
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [currentExam, setCurrentExam] = useState<Exam | null>(exams[0] || null);
  const [activeTabSub, setActiveTabSub] = useState<'info' | 'questions' | 'security' | 'submissions'>('info');
  const [isFetchingForm, setIsFetchingForm] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [fetchSuccess, setFetchSuccess] = useState<string | null>(null);
  const [fetchWarnings, setFetchWarnings] = useState<string[]>([]);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);
  const [inliningIndex, setInliningIndex] = useState<number | null>(null);
  const [isTestingSheet, setIsTestingSheet] = useState<boolean>(false);
  const [sheetCheckBanner, setSheetCheckBanner] = useState<{ ok: boolean; message: string } | null>(null);
  const [isCheckingFormReady, setIsCheckingFormReady] = useState<boolean>(false);
  const [formReadyBanner, setFormReadyBanner] = useState<{ ok: boolean; message: string } | null>(null);
  const [isTestingWebhook, setIsTestingWebhook] = useState<boolean>(false);
  const [webhookCheckBanner, setWebhookCheckBanner] = useState<{ ok: boolean; message: string } | null>(null);
  const [showAppsScriptCode, setShowAppsScriptCode] = useState<boolean>(false);
  const [copiedAppsScript, setCopiedAppsScript] = useState<boolean>(false);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [violationRequests, setViolationRequests] = useState<ViolationApprovalRequest[]>([]);
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [isRefreshingRequests, setIsRefreshingRequests] = useState<boolean>(false);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [hasGoogleToken, setHasGoogleToken] = useState<boolean>(Boolean(getWorkspaceAccessToken()));
  const [isSigningInGoogle, setIsSigningInGoogle] = useState<boolean>(false);
  const [isImportingWithKeys, setIsImportingWithKeys] = useState<boolean>(false);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = initGoogleWorkspaceAuth(
      (user) => {
        setGoogleUser(user);
        setHasGoogleToken(true);
      },
      () => {
        setGoogleUser(null);
        setHasGoogleToken(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleGoogleSignIn = async () => {
    setIsSigningInGoogle(true);
    setGoogleAuthError(null);
    setFetchError(null);
    try {
      const result = await signInWithGoogleForForms();
      setGoogleUser(result.user);
      setHasGoogleToken(true);
    } catch (err: unknown) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: string }).code) : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setGoogleAuthError('Jendela masuk Google ditutup sebelum selesai.');
      } else {
        setGoogleAuthError(
          err instanceof Error ? err.message : 'Gagal masuk dengan akun Google. Silakan coba lagi.'
        );
      }
    } finally {
      setIsSigningInGoogle(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await signOutGoogleWorkspace();
    setGoogleUser(null);
    setHasGoogleToken(false);
    setGoogleAuthError(null);
  };

  const loadViolationRequests = useCallback(async (silent = true) => {
    if (!silent) setIsRefreshingRequests(true);
    try {
      const list = await fetchViolationApprovalRequests();
      setViolationRequests(list);
    } finally {
      if (!silent) setIsRefreshingRequests(false);
    }
  }, []);

  useEffect(() => {
    void loadViolationRequests(true);
    const interval = setInterval(() => {
      void loadViolationRequests(true);
    }, 3000);
    const onStorage = () => {
      void loadViolationRequests(true);
    };
    window.addEventListener('storage', onStorage);
    return () => {
      clearInterval(interval);
      window.removeEventListener('storage', onStorage);
    };
  }, [loadViolationRequests]);

  const handleViolationDecision = async (reqId: string, decision: 'approved' | 'rejected') => {
    setDecidingId(reqId);
    try {
      const note = decisionNotes[reqId] || '';
      await decideViolationApprovalRequest(reqId, decision, note);
      await loadViolationRequests(true);
    } finally {
      setDecidingId(null);
    }
  };

  const handleClearViolationRequest = async (reqId: string) => {
    await deleteViolationApprovalRequest(reqId);
    await loadViolationRequests(true);
  };

  const pendingRequestsAll = violationRequests.filter(r => r.status === 'pending');
  const currentExamRequests = currentExam
    ? violationRequests.filter(r => r.examId === currentExam.id)
    : violationRequests;
  const currentExamPendingCount = currentExamRequests.filter(r => r.status === 'pending').length;

  const handleNewExam = () => {
    const newExam: Exam = {
      id: 'exam-' + Date.now(),
      title: 'Ulangan Baru Mata Pelajaran',
      subject: 'Pelajaran',
      className: 'X / XI / XII',
      durationMinutes: 90,
      token: 'CBT' + Date.now().toString(36).toUpperCase().slice(-5),
      googleFormUrl: '',
      googleSheetUrl: 'https://docs.google.com/spreadsheets/d/1.../edit',
      passingScore: 75,
      antiCheat: {
        fullscreen: true,
        blockRightClick: true,
        blockCopyPaste: true,
        detectTabSwitch: true,
        maxTabSwitches: 3,
        requireTeacherApprovalOnLimit: true,
        teacherUnlockCode: 'GURU' + Math.floor(1000 + Math.random() * 9000),
        keepAwake: true,
        shuffleQuestions: true,
        oneQuestionPerPage: true,
      },
      questions: [
        {
          id: 'q-' + Date.now(),
          text: 'Contoh Pertanyaan Ujian 1?',
          options: ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D'],
          correctAnswer: 0,
          points: 20,
        }
      ],
      createdAt: new Date().toISOString()
    };
    setExams([newExam, ...exams]);
    setCurrentExam(newExam);
    setSelectedExamId(newExam.id);
    setFetchError(null);
    setFetchSuccess(null);
    setFetchWarnings([]);
    setImageUploadError(null);
    setIsEditing(true);
  };

  const handleSaveExam = () => {
    if (!currentExam) return;
    setExams(exams.map(e => (e.id === currentExam.id ? currentExam : e)));
    setIsEditing(false);
    setSaveBanner('Perubahan ujian berhasil disimpan!');
    setTimeout(() => setSaveBanner(null), 3000);
  };

  const applyFetchedFormToExam = (
    data: Awaited<ReturnType<typeof fetchQuestionsFromGoogleForm>>,
    editUrlOverride?: string
  ) => {
    if (!currentExam) return;
    const updatedExam: Exam = {
      ...currentExam,
      title:
        currentExam.title === 'Ulangan Baru Mata Pelajaran' && data.title
          ? data.title
          : currentExam.title,
      googleFormUrl: data.embedUrl || currentExam.googleFormUrl,
      googleFormEditUrl: editUrlOverride ?? currentExam.googleFormEditUrl,
      formActionUrl: data.actionUrl || currentExam.formActionUrl,
      formFbzx: data.fbzx ?? currentExam.formFbzx,
      collectsEmail: data.collectsEmail ?? false,
      sectionCount: data.sectionCount,
      identityFields: data.identityFields,
      syncedFormUrl: data.embedUrl,
      lastSyncedAt: new Date().toISOString(),
      questions: data.questions,
    };

    setCurrentExam(updatedExam);
    setExams(prev => prev.map(e => (e.id === updatedExam.id ? updatedExam : e)));

    const mappedIdentity: string[] = [];
    if (data.identityFields.nameEntryId) mappedIdentity.push('Nama');
    if (data.identityFields.nisEntryId) mappedIdentity.push('Nomor Ujian');
    if (data.identityFields.classEntryId) mappedIdentity.push('Kelas');
    if (data.identityFields.tokenEntryId) mappedIdentity.push('Token');

    const identityInfo =
      mappedIdentity.length > 0
        ? ` Kolom identitas dipetakan otomatis: ${mappedIdentity.join(', ')}.`
        : '';
    const imageInfo =
      data.inlinedImageCount && data.inlinedImageCount > 0
        ? `, ${data.inlinedImageCount} gambar disematkan permanen`
        : data.imageCount && data.imageCount > 0
        ? `, ${data.imageCount} gambar terdeteksi`
        : '';
    const keyInfo =
      data.source === 'forms-api'
        ? data.keyedCount && data.keyedCount > 0
          ? ` beserta ${data.keyedCount} kunci jawaban & poin otomatis (nilai ujian langsung tampil setelah siswa selesai!)`
          : ' (belum ditemukan kunci jawaban di Google Form)'
        : '';

    if (data.warnings && data.warnings.length > 0) {
      setFetchWarnings(data.warnings);
    }

    setFetchSuccess(
      `Berhasil mengimpor ${data.questions.length} butir soal${keyInfo}${imageInfo} dari "${data.title}".${identityInfo}`
    );
  };

  const handleImportWithKeysFromGoogleForms = async () => {
    if (!currentExam) return;
    const editUrlCandidate = (currentExam.googleFormEditUrl || '').trim() || currentExam.googleFormUrl.trim();
    if (!editUrlCandidate) {
      setFetchError(
        'Tempel URL Editor Google Form terlebih dahulu (contoh: https://docs.google.com/forms/d/1ABC.../edit).'
      );
      setFetchSuccess(null);
      return;
    }

    let token = getWorkspaceAccessToken();
    if (!token) {
      setIsSigningInGoogle(true);
      setGoogleAuthError(null);
      try {
        const res = await signInWithGoogleForForms();
        setGoogleUser(res.user);
        setHasGoogleToken(true);
        token = res.accessToken;
      } catch (err) {
        setGoogleAuthError(
          err instanceof Error ? err.message : 'Silakan masuk dengan akun Google pemilik formulir terlebih dahulu.'
        );
        setIsSigningInGoogle(false);
        return;
      } finally {
        setIsSigningInGoogle(false);
      }
    }

    setIsImportingWithKeys(true);
    setFetchError(null);
    setFetchSuccess(null);
    setFetchWarnings([]);
    setGoogleAuthError(null);

    try {
      const data = await fetchQuestionsAndKeysFromGoogleFormsApi(editUrlCandidate, token);
      applyFetchedFormToExam(data, editUrlCandidate);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengimpor soal & kunci jawaban dari Google Forms.';
      if (msg === 'AUTH_EXPIRED') {
        clearWorkspaceAccessToken();
        setHasGoogleToken(false);
        setGoogleAuthError('Sesi akun Google telah berakhir. Klik "Sign in with Google" untuk masuk kembali.');
      } else {
        setFetchError(msg);
      }
    } finally {
      setIsImportingWithKeys(false);
    }
  };

  const handleFetchFromGoogleForm = async () => {
    if (!currentExam) return;
    const rawUrl = currentExam.googleFormUrl.trim();
    if (!rawUrl) {
      setFetchError('Masukkan URL Google Form terlebih dahulu (contoh: https://docs.google.com/forms/d/e/.../viewform atau https://forms.gle/...).');
      setFetchSuccess(null);
      return;
    }

    // If user is already signed in with Google and pasted an /edit URL, import WITH answer keys automatically!
    const token = getWorkspaceAccessToken();
    const editCheck = extractGoogleFormEditId(rawUrl);
    if (token && editCheck.formId) {
      setIsImportingWithKeys(true);
      setFetchError(null);
      setFetchSuccess(null);
      setFetchWarnings([]);
      try {
        const data = await fetchQuestionsAndKeysFromGoogleFormsApi(rawUrl, token);
        applyFetchedFormToExam(data, rawUrl);
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'AUTH_EXPIRED') {
          clearWorkspaceAccessToken();
          setHasGoogleToken(false);
        }
        // Fall through to public fetch if API fails
      } finally {
        setIsImportingWithKeys(false);
      }
    }

    setIsFetchingForm(true);
    setFetchError(null);
    setFetchSuccess(null);
    setFetchWarnings([]);

    try {
      const data = await fetchQuestionsFromGoogleForm(rawUrl);
      applyFetchedFormToExam(data);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Gagal mengambil soal dari Google Form.');
    } finally {
      setIsFetchingForm(false);
    }
  };

  const handleTestGoogleSheet = async () => {
    if (!currentExam) return;
    setIsTestingSheet(true);
    setSheetCheckBanner(null);
    try {
      const result = await checkStudentSubmissionInGoogleSheet(currentExam.googleSheetUrl);
      setSheetCheckBanner({ ok: result.accessible, message: result.message });
    } catch {
      setSheetCheckBanner({ ok: false, message: 'Gagal memeriksa koneksi Google Sheets.' });
    } finally {
      setIsTestingSheet(false);
    }
  };

  const handleCheckFormReady = async () => {
    if (!currentExam) return;
    const targetUrl = (currentExam.formActionUrl || currentExam.googleFormUrl || '').trim();
    if (!targetUrl) {
      setFormReadyBanner({ ok: false, message: 'Isi atau impor URL Google Form terlebih dahulu.' });
      return;
    }
    setIsCheckingFormReady(true);
    setFormReadyBanner(null);
    try {
      const result = await checkGoogleFormSubmitReadiness(targetUrl);
      setFormReadyBanner({ ok: result.ok, message: result.message });
    } catch {
      setFormReadyBanner({ ok: false, message: 'Gagal memeriksa kesiapan kirim Google Form.' });
    } finally {
      setIsCheckingFormReady(false);
    }
  };

  const handleTestWebhook = async () => {
    if (!currentExam) return;
    const webhookUrl = (currentExam.googleSheetWebhookUrl || '').trim();
    if (!webhookUrl) {
      setWebhookCheckBanner({
        ok: false,
        message: 'Tempel URL Web App Google Apps Script (https://script.google.com/macros/s/.../exec) terlebih dahulu.',
      });
      return;
    }
    setIsTestingWebhook(true);
    setWebhookCheckBanner(null);
    try {
      const result = await testGoogleSheetWebhook(webhookUrl);
      setWebhookCheckBanner(result);
    } catch {
      setWebhookCheckBanner({ ok: false, message: 'Gagal menghubungi Web App Google Apps Script.' });
    } finally {
      setIsTestingWebhook(false);
    }
  };

  const handleCopyAppsScript = () => {
    navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_TEMPLATE);
    setCopiedAppsScript(true);
    setTimeout(() => setCopiedAppsScript(false), 3000);
  };

  const handleInlineImageUrl = async (index: number, rawUrl: string) => {
    if (!currentExam) return;
    setImageUploadError(null);
    setInliningIndex(index);
    try {
      const dataUri = await inlineQuestionImage(rawUrl);
      const target = currentExam.questions[index];
      if (target) {
        updateQuestion(index, { ...target, imageUrl: dataUri });
      }
    } catch (err) {
      setImageUploadError(err instanceof Error ? err.message : 'Gagal menyematkan gambar.');
    } finally {
      setInliningIndex(null);
    }
  };

  const handleDeleteExam = (id: string) => {
    const remaining = exams.filter(e => e.id !== id);
    setExams(remaining);
    if (currentExam?.id === id) {
      setCurrentExam(remaining[0] || null);
      setSelectedExamId(remaining[0]?.id || '');
    }
  };

  const handleSelectExam = (exam: Exam) => {
    setCurrentExam(exam);
    setSelectedExamId(exam.id);
    setFetchError(null);
    setFetchSuccess(null);
    setFetchWarnings([]);
    setImageUploadError(null);
    setSheetCheckBanner(null);
    setSaveBanner(null);
    setIsEditing(false);
  };

  const addQuestion = () => {
    if (!currentExam) return;
    const newQ: Question = {
      id: 'q-' + Date.now(),
      text: 'Pertanyaan baru...',
      options: ['Opsi A', 'Opsi B', 'Opsi C', 'Opsi D'],
      correctAnswer: 0,
      points: 20
    };
    setCurrentExam({
      ...currentExam,
      questions: [...currentExam.questions, newQ]
    });
  };

  const updateQuestion = (index: number, updated: Question) => {
    if (!currentExam) return;
    const newQuestions = [...currentExam.questions];
    newQuestions[index] = updated;
    setCurrentExam({ ...currentExam, questions: newQuestions });
  };

  const handleQuestionImageUpload = (index: number, file: File) => {
    if (!currentExam) return;
    setImageUploadError(null);
    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      setImageUploadError('Format gambar harus PNG, JPG, WEBP, atau GIF.');
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      setImageUploadError('Ukuran gambar maksimal 1,5 MB agar ringan dibuka siswa.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const target = currentExam.questions[index];
        if (target) {
          updateQuestion(index, { ...target, imageUrl: reader.result });
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const deleteQuestion = (index: number) => {
    if (!currentExam) return;
    const newQuestions = currentExam.questions.filter((_, i) => i !== index);
    setCurrentExam({ ...currentExam, questions: newQuestions });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Top Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8 bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl">
        <div>
          <div className="flex items-center space-x-2 text-blue-400 text-xs font-semibold uppercase tracking-wider mb-1">
            <Sparkles className="w-4 h-4" />
            <span>Dashboard Guru & Pembuat Soal CBT</span>
          </div>
          <h2 className="text-2xl font-bold text-white">Kelola Ujian Sekolah & Google Form</h2>
          <p className="text-sm text-slate-400 mt-1">
            Buat soal ujian, atur token, durasi, keamanan anti-curang, dan integrasikan dengan Blogspot & Google Sheets.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleNewExam}
            className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-500 text-white font-medium px-4 py-2.5 rounded-xl transition-all shadow-lg shadow-blue-600/30 text-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Ujian Baru</span>
          </button>
        </div>
      </div>

      {pendingRequestsAll.length > 0 && activeTabSub !== 'security' && (
        <div className="mb-6 bg-red-600/15 border border-red-500/40 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm text-red-200">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
            <span>
              <b>{pendingRequestsAll.length} siswa</b> mencapai batas pelanggaran membuka tab dan sedang menunggu persetujuan atau penolakan Anda.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTabSub('security')}
            className="bg-red-600 hover:bg-red-500 text-white font-bold px-4 py-2 rounded-xl text-xs whitespace-nowrap transition-all"
          >
            Tinjau Permintaan Sekarang
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Left Sidebar: List of Exams */}
        <div className="lg:col-span-1 space-y-3">
          <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider px-1">
            Daftar Ujian Aktif ({exams.length})
          </h3>
          <div className="space-y-2">
            {exams.map(exam => {
              const isSelected = currentExam?.id === exam.id;
              return (
                <div
                  key={exam.id}
                  onClick={() => handleSelectExam(exam)}
                  className={`p-4 rounded-xl cursor-pointer transition-all border ${
                    isSelected
                      ? 'bg-blue-600/10 border-blue-500 shadow-md shadow-blue-500/10 text-white'
                      : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-900 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-blue-500/20 text-blue-300">
                      {exam.subject}
                    </span>
                    <span className="text-xs text-slate-400">{exam.className}</span>
                  </div>
                  <h4 className="font-semibold text-sm mt-2 line-clamp-2">{exam.title}</h4>
                  <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-800/80 text-xs text-slate-400">
                    <span className="flex items-center gap-1 font-mono text-amber-400">
                      <Key className="w-3.5 h-3.5" /> {exam.token}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {exam.durationMinutes} mnt
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Main Content */}
        <div className="lg:col-span-3">
          {currentExam ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
              {/* Exam Header Bar */}
              <div className="p-6 border-b border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900/80">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="bg-blue-500/20 text-blue-400 text-xs px-2.5 py-0.5 rounded-full font-medium">
                      {currentExam.subject}
                    </span>
                    <span className="bg-slate-800 text-slate-300 text-xs px-2.5 py-0.5 rounded-full font-medium">
                      {currentExam.className}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-white">{currentExam.title}</h3>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => onSelectExamForGenerator(currentExam)}
                    className="flex items-center space-x-1.5 bg-indigo-600 hover:bg-indigo-500 text-white px-3.5 py-2 rounded-xl text-xs font-medium transition-all shadow-md shadow-indigo-600/20"
                  >
                    <Code className="w-4 h-4" />
                    <span>Generate Skrip Blogger</span>
                  </button>
                  <button
                    onClick={() => onSelectExamForSimulator(currentExam)}
                    className="flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2 rounded-xl text-xs font-medium transition-all shadow-md shadow-emerald-600/20"
                  >
                    <Play className="w-4 h-4" />
                    <span>Uji Coba Siswa</span>
                  </button>
                  <button
                    onClick={() => handleDeleteExam(currentExam.id)}
                    className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-xl transition-all border border-red-500/20"
                    title="Hapus Ujian"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Tabs for Exam Config */}
              <div className="flex border-b border-slate-800 bg-slate-950/40 px-6 overflow-x-auto">
                <button
                  onClick={() => setActiveTabSub('info')}
                  className={`py-3 px-4 text-sm font-medium border-b-2 transition-all whitespace-nowrap ${
                    activeTabSub === 'info'
                      ? 'border-blue-500 text-blue-400'
                      : 'border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  ⚙️ Pengaturan & Google Form
                </button>
                <button
                  onClick={() => setActiveTabSub('questions')}
                  className={`py-3 px-4 text-sm font-medium border-b-2 transition-all whitespace-nowrap ${
                    activeTabSub === 'questions'
                      ? 'border-blue-500 text-blue-400'
                      : 'border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  📝 Butir Soal ({currentExam.questions.length})
                </button>
                <button
                  onClick={() => setActiveTabSub('security')}
                  className={`py-3 px-4 text-sm font-medium border-b-2 transition-all whitespace-nowrap flex items-center gap-2 ${
                    activeTabSub === 'security'
                      ? 'border-blue-500 text-blue-400'
                      : 'border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  <span>🛡️ Keamanan &amp; Anti-Curang</span>
                  {pendingRequestsAll.length > 0 && (
                    <span className="bg-red-600 text-white text-[11px] font-bold px-2 py-0.5 rounded-full animate-pulse">
                      {pendingRequestsAll.length}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => setActiveTabSub('submissions')}
                  className={`py-3 px-4 text-sm font-medium border-b-2 transition-all whitespace-nowrap ${
                    activeTabSub === 'submissions'
                      ? 'border-blue-500 text-blue-400'
                      : 'border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  📊 Google Sheets & Hasil
                </button>
              </div>

              {/* Tab Contents */}
              <div className="p-6">
                {activeTabSub === 'info' && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase mb-2">
                          Judul Ulangan / Ujian
                        </label>
                        <input
                          type="text"
                          value={currentExam.title}
                          onChange={e => setCurrentExam({ ...currentExam, title: e.target.value })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase mb-2">
                          Mata Pelajaran
                        </label>
                        <input
                          type="text"
                          value={currentExam.subject}
                          onChange={e => setCurrentExam({ ...currentExam, subject: e.target.value })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase mb-2">
                          Kelas / Angkatan
                        </label>
                        <input
                          type="text"
                          value={currentExam.className}
                          onChange={e => setCurrentExam({ ...currentExam, className: e.target.value })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase mb-2">
                          Durasi Ujian (Menit)
                        </label>
                        <input
                          type="number"
                          value={currentExam.durationMinutes}
                          onChange={e => setCurrentExam({ ...currentExam, durationMinutes: Number(e.target.value) })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase mb-2">
                          Token Ujian (Rahasia)
                        </label>
                        <input
                          type="text"
                          value={currentExam.token}
                          onChange={e => setCurrentExam({ ...currentExam, token: e.target.value.toUpperCase() })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-amber-400 font-mono font-bold text-sm focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase mb-2">
                          KKM / Nilai Kelulusan
                        </label>
                        <input
                          type="number"
                          value={currentExam.passingScore}
                          onChange={e => setCurrentExam({ ...currentExam, passingScore: Number(e.target.value) })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-800 space-y-5">
                      {/* Direct Google Forms Import WITH Answer Keys */}
                      <div className="bg-gradient-to-br from-emerald-950/40 via-slate-950 to-blue-950/30 border border-emerald-500/35 rounded-2xl p-5 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <Key className="w-4 h-4 text-emerald-400 shrink-0" />
                              <h4 className="font-bold text-white text-sm">
                                Impor Soal + Kunci Jawaban Otomatis dari Google Forms
                              </h4>
                              <span className="text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                                Nilai Langsung Tampil
                              </span>
                            </div>
                            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                              Masuk dengan akun Google pemilik/editor formulir lalu tempel <b>URL Editor Google Form</b> (<span className="font-mono text-emerald-300">.../forms/d/.../edit</span>) untuk menarik soal, gambar, poin, dan <b>kunci jawaban kuis</b> sekaligus.
                            </p>
                          </div>

                          <div className="shrink-0">
                            {hasGoogleToken && googleUser ? (
                              <div className="flex items-center gap-2 bg-slate-900 border border-emerald-500/40 rounded-xl px-3 py-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                <div className="text-xs">
                                  <span className="block font-semibold text-white leading-tight">
                                    {googleUser.displayName || 'Akun Google Terhubung'}
                                  </span>
                                  <span className="block text-[11px] text-slate-400 leading-tight">
                                    {googleUser.email}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleGoogleSignOut()}
                                  title="Keluar akun Google"
                                  className="ml-1 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                                >
                                  <LogOut className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isSigningInGoogle}
                                onClick={() => void handleGoogleSignIn()}
                                className="inline-flex items-center gap-2.5 bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-800 border border-slate-300 font-medium px-4 py-2.5 rounded-xl text-xs shadow-sm transition-all whitespace-nowrap"
                              >
                                <svg
                                  version="1.1"
                                  xmlns="http://www.w3.org/2000/svg"
                                  viewBox="0 0 48 48"
                                  className="w-4 h-4 shrink-0"
                                >
                                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                                  <path fill="none" d="M0 0h48v48H0z" />
                                </svg>
                                <span>{isSigningInGoogle ? 'Menghubungkan...' : 'Sign in with Google'}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {googleAuthError && (
                          <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-xs p-3 rounded-xl flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                            <span>{googleAuthError}</span>
                          </div>
                        )}

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1.5">
                            URL Editor Google Form (salin dari address bar saat mengedit form)
                          </label>
                          <div className="flex flex-col sm:flex-row gap-2.5">
                            <input
                              type="text"
                              value={currentExam.googleFormEditUrl || ''}
                              onChange={e =>
                                setCurrentExam({ ...currentExam, googleFormEditUrl: e.target.value })
                              }
                              placeholder="https://docs.google.com/forms/d/1ABCDefgh.../edit"
                              className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-white font-mono text-xs focus:outline-none focus:border-emerald-500"
                            />
                            <button
                              type="button"
                              disabled={isImportingWithKeys || isSigningInGoogle}
                              onClick={() => void handleImportWithKeysFromGoogleForms()}
                              className="flex items-center justify-center space-x-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold px-4 py-2.5 rounded-xl text-xs transition-all shadow-md shadow-emerald-600/25 whitespace-nowrap"
                            >
                              {isImportingWithKeys ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  <span>Mengimpor Soal &amp; Kunci...</span>
                                </>
                              ) : (
                                <>
                                  <Key className="w-4 h-4" />
                                  <span>Impor Soal + Kunci Jawaban</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Public Link Import (Fallback without Google Sign-In) */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase mb-2 flex flex-wrap items-center justify-between gap-2">
                          <span>URL Google Form Publik (Link Share Siswa)</span>
                          <span className="text-blue-400 font-normal lowercase text-xs">
                            Otomatis terisi saat impor dengan kunci, atau tempel forms.gle/... / viewform (tanpa kunci)
                          </span>
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <input
                            type="text"
                            value={currentExam.googleFormUrl}
                            onChange={e => setCurrentExam({ ...currentExam, googleFormUrl: e.target.value })}
                            placeholder="https://docs.google.com/forms/d/e/1FAIpQL.../viewform atau https://forms.gle/..."
                            className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white font-mono text-xs focus:outline-none focus:border-blue-500"
                          />
                          <button
                            type="button"
                            disabled={isFetchingForm || isImportingWithKeys}
                            onClick={handleFetchFromGoogleForm}
                            className="flex items-center justify-center space-x-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-60 text-slate-100 font-semibold px-4 py-2.5 rounded-xl text-xs transition-all whitespace-nowrap"
                          >
                            {isFetchingForm ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Mengambil Soal...</span>
                              </>
                            ) : (
                              <>
                                <DownloadCloud className="w-4 h-4" />
                                <span>Ambil Soal Publik</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isCheckingFormReady}
                            onClick={handleCheckFormReady}
                            className="flex items-center justify-center space-x-1.5 bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/40 disabled:opacity-60 text-emerald-200 font-semibold px-3.5 py-2.5 rounded-xl text-xs transition-all whitespace-nowrap"
                          >
                            {isCheckingFormReady ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Mengecek...</span>
                              </>
                            ) : (
                              <>
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>Cek Kesiapan Kirim</span>
                              </>
                            )}
                          </button>
                        </div>

                        {formReadyBanner && (
                          <div className={`mt-2.5 text-xs p-3 rounded-xl border flex items-start gap-2 ${
                            formReadyBanner.ok
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                          }`}>
                            {formReadyBanner.ok ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                            )}
                            <span>{formReadyBanner.message}</span>
                          </div>
                        )}

                        {fetchError && (
                          <div className="mt-3 bg-red-500/10 border border-red-500/30 text-red-300 text-xs p-3.5 rounded-xl flex items-start gap-2.5">
                            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                            <span>{fetchError}</span>
                          </div>
                        )}

                        {fetchSuccess && (
                          <div className="mt-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs p-3.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-start gap-2">
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                              <span>{fetchSuccess}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveTabSub('questions')}
                              className="bg-emerald-600/30 hover:bg-emerald-600/40 text-emerald-200 px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap self-start sm:self-center"
                            >
                              Lihat Soal ({currentExam.questions.length})
                            </button>
                          </div>
                        )}

                        {fetchWarnings.length > 0 && (
                          <div className="mt-3 bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs p-3.5 rounded-xl space-y-1.5">
                            {fetchWarnings.map((warn, wIdx) => (
                              <div key={wIdx} className="flex items-start gap-2">
                                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                                <span>{warn}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {!fetchSuccess && currentExam.lastSyncedAt && (
                          <div className="mt-2 text-xs text-emerald-400/90 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              Tersinkronisasi dengan Google Form ({currentExam.questions.length} soal siap tampil di CBT &amp; Blogspot).
                            </span>
                          </div>
                        )}
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase mb-2 flex flex-wrap items-center justify-between gap-2">
                          <span>URL Google Sheets (Database Jawaban &amp; Proteksi Ujian 1x)</span>
                          <span className="text-emerald-400 font-normal lowercase text-xs">
                            Atur Bagikan Sheet: Siapa saja yang memiliki link → Pelihat
                          </span>
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <input
                            type="text"
                            value={currentExam.googleSheetUrl}
                            onChange={e => {
                              setSheetCheckBanner(null);
                              setCurrentExam({ ...currentExam, googleSheetUrl: e.target.value });
                            }}
                            placeholder="https://docs.google.com/spreadsheets/d/1.../edit"
                            className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white font-mono text-xs focus:outline-none focus:border-blue-500"
                          />
                          <button
                            type="button"
                            disabled={isTestingSheet}
                            onClick={handleTestGoogleSheet}
                            className="flex items-center justify-center space-x-1.5 bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 font-semibold px-4 py-2.5 rounded-xl text-xs transition-all whitespace-nowrap"
                          >
                            {isTestingSheet ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Memeriksa...</span>
                              </>
                            ) : (
                              <>
                                <ShieldCheck className="w-4 h-4" />
                                <span>Tes Proteksi 1x Submit</span>
                              </>
                            )}
                          </button>
                        </div>
                        {sheetCheckBanner && (
                          <div className={`mt-2.5 text-xs p-3 rounded-xl border flex items-start gap-2 ${
                            sheetCheckBanner.ok
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                          }`}>
                            {sheetCheckBanner.ok ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                            )}
                            <span>{sheetCheckBanner.message}</span>
                          </div>
                        )}
                      </div>

                      {/* Direct Google Sheets Web App (Apps Script) — 100% Anti-Gagal */}
                      <div className="bg-emerald-950/20 border border-emerald-500/30 rounded-2xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <label className="block text-xs font-bold text-emerald-300 uppercase">
                              URL Web App Google Apps Script — Simpan Langsung ke Google Sheets (Direkomendasikan / Anti-Gagal)
                            </label>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              Menyimpan Nama, Nomor Ujian, Kelas, Nilai, Jumlah Benar, Pelanggaran Tab, &amp; Jawaban langsung ke Google Sheets dari Aplikasi maupun Blogspot — tetap masuk walaupun waktu habis atau Google Form memblokir kiriman.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowAppsScriptCode(v => !v)}
                            className="flex items-center gap-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 px-3 py-1.5 rounded-lg whitespace-nowrap"
                          >
                            <Code className="w-3.5 h-3.5" />
                            <span>{showAppsScriptCode ? 'Sembunyikan Kode Script' : 'Cara Setup & Kode Apps Script'}</span>
                          </button>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <input
                            type="text"
                            value={currentExam.googleSheetWebhookUrl || ''}
                            onChange={e => {
                              const nextVal = e.target.value;
                              setWebhookCheckBanner(null);
                              const updated = { ...currentExam, googleSheetWebhookUrl: nextVal };
                              setCurrentExam(updated);
                              setExams(prev => prev.map(ex => (ex.id === updated.id ? updated : ex)));
                            }}
                            placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                            className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white font-mono text-xs focus:outline-none focus:border-emerald-500"
                          />
                          <button
                            type="button"
                            disabled={isTestingWebhook}
                            onClick={handleTestWebhook}
                            className="flex items-center justify-center space-x-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 font-semibold px-4 py-2.5 rounded-xl text-xs transition-all whitespace-nowrap"
                          >
                            {isTestingWebhook ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Menguji...</span>
                              </>
                            ) : (
                              <>
                                <ShieldCheck className="w-4 h-4" />
                                <span>Tes Apps Script</span>
                              </>
                            )}
                          </button>
                        </div>

                        {webhookCheckBanner && (
                          <div className={`text-xs p-3 rounded-xl border flex items-start gap-2 ${
                            webhookCheckBanner.ok
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                          }`}>
                            {webhookCheckBanner.ok ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                            )}
                            <span>{webhookCheckBanner.message}</span>
                          </div>
                        )}

                        {showAppsScriptCode && (
                          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <ol className="text-[11px] text-slate-300 list-decimal list-inside space-y-0.5">
                                <li>Buka Google Sheets hasil ujian Anda → klik menu <b>Ekstensi → Apps Script</b>.</li>
                                <li>Hapus isi lama, tempel kode di bawah, lalu klik <b>Simpan</b>.</li>
                                <li>Klik <b>Terapkan (Deploy) → Deployment baru → Jenis: Aplikasi Web</b>.</li>
                                <li>Atur <b>Jalankan sebagai: Saya</b> dan <b>Yang memiliki akses: Siapa saja (Anyone)</b> → klik Terapkan.</li>
                                <li>Salin URL Aplikasi Web (berakhiran <code>/exec</code>) lalu tempel ke kolom di atas.</li>
                              </ol>
                              <button
                                type="button"
                                onClick={handleCopyAppsScript}
                                className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-3 py-1.5 rounded-lg text-xs self-start"
                              >
                                {copiedAppsScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                <span>{copiedAppsScript ? 'Tersalin!' : 'Salin Kode Apps Script'}</span>
                              </button>
                            </div>
                            <pre className="text-[11px] font-mono text-emerald-200/90 bg-slate-900 border border-slate-800 rounded-lg p-3 overflow-x-auto max-h-56">
                              {GOOGLE_APPS_SCRIPT_TEMPLATE}
                            </pre>
                          </div>
                        )}
                      </div>
                    </div>

                    {saveBanner && (
                      <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs px-4 py-2.5 rounded-xl flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <span>{saveBanner}</span>
                      </div>
                    )}

                    <div className="flex justify-end pt-4">
                      <button
                        onClick={handleSaveExam}
                        className="bg-blue-600 hover:bg-blue-500 text-white font-medium px-6 py-2.5 rounded-xl text-sm transition-all shadow-lg shadow-blue-600/30"
                      >
                        Simpan Perubahan
                      </button>
                    </div>
                  </div>
                )}

                {activeTabSub === 'questions' && (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm text-slate-300 font-medium">
                          {currentExam.formActionUrl
                            ? `Bank Soal tersinkronisasi dari Google Form (${currentExam.questions.length} butir)`
                            : 'Atur bank soal manual atau tarik otomatis dari URL Google Form.'}
                        </p>
                        {currentExam.formActionUrl && (
                          <p className="text-xs text-slate-400 mt-0.5">
                            Kunci jawaban asli dinilai otomatis oleh fitur Quiz di Google Form &amp; Google Sheets. Anda juga dapat menandai kunci jawaban di sini untuk pratinjau nilai langsung.
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isFetchingForm}
                          onClick={handleFetchFromGoogleForm}
                          className="flex items-center space-x-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 px-3 py-2 rounded-xl text-xs font-medium"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isFetchingForm ? 'animate-spin' : ''}`} />
                          <span>Tarik dari Google Form</span>
                        </button>
                        <button
                          onClick={addQuestion}
                          className="flex items-center space-x-1.5 bg-blue-600 hover:bg-blue-500 text-white px-3 py-2 rounded-xl text-xs font-medium"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Tambah Soal</span>
                        </button>
                      </div>
                    </div>

                    {fetchError && (
                      <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-xs p-3.5 rounded-xl flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                        <span>{fetchError}</span>
                      </div>
                    )}

                    {fetchWarnings.length > 0 && (
                      <div className="bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs p-3.5 rounded-xl space-y-1.5">
                        {fetchWarnings.map((warn, wIdx) => (
                          <div key={wIdx} className="flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                            <span>{warn}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {imageUploadError && (
                      <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-xs p-3 rounded-xl flex items-center justify-between gap-2">
                        <span>{imageUploadError}</span>
                        <button type="button" onClick={() => setImageUploadError(null)} className="text-red-300 hover:text-white">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    {(() => {
                      const gradableQuestions = currentExam.questions.filter(q => q.type !== 'paragraph');
                      const keyedCount = gradableQuestions.filter(questionHasAnswerKey).length;
                      if (gradableQuestions.length === 0) return null;
                      return (
                        <div className={`text-xs p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                          keyedCount === gradableQuestions.length
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                            : 'bg-blue-500/10 border-blue-500/30 text-blue-200'
                        }`}>
                          <span>
                            <b>Kunci Jawaban Tersedia: {keyedCount} / {gradableQuestions.length} soal.</b>{' '}
                            {keyedCount < gradableQuestions.length
                              ? 'Gunakan "Impor Soal + Kunci Jawaban" di tab Pengaturan & Google Form, atau tandai langsung kunci jawaban di bawah agar nilai langsung tampil setelah siswa selesai.'
                              : 'Halaman setelah Submit akan langsung menampilkan Nilai Akhir dan jumlah jawaban benar siswa.'}
                          </span>
                        </div>
                      );
                    })()}

                    <div className="space-y-4">
                      {currentExam.questions.map((q, idx) => {
                        const displayImageSrc = getDisplayImageUrl(q.imageUrl);
                        const isEmbeddedDataUri = Boolean(q.imageUrl?.startsWith('data:image/'));
                        const isExternalUrl = Boolean(q.imageUrl?.startsWith('https://'));
                        const hasKey = questionHasAnswerKey(q);
                        return (
                        <div key={q.id} className="bg-slate-950 border border-slate-800 p-5 rounded-xl space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center flex-wrap gap-2">
                              <span className="text-xs font-bold text-blue-400 bg-blue-500/10 px-2.5 py-1 rounded-lg">
                                Soal #{idx + 1}
                              </span>
                              {q.type && (
                                <span className="text-[11px] text-slate-300 bg-slate-800 px-2 py-0.5 rounded">
                                  {q.type === 'multiple_choice'
                                    ? 'Pilihan Ganda'
                                    : q.type === 'checkbox'
                                    ? 'Kotak Centang'
                                    : q.type === 'dropdown'
                                    ? 'Dropdown'
                                    : q.type === 'paragraph'
                                    ? 'Uraian'
                                    : 'Isian Singkat'}
                                </span>
                              )}
                              {q.entryId && (
                                <span className="text-[11px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded">
                                  {q.entryId}
                                </span>
                              )}
                              {q.type !== 'paragraph' && (
                                <span className={`text-[11px] px-2 py-0.5 rounded font-medium ${
                                  hasKey
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-amber-500/15 text-amber-300'
                                }`}>
                                  {q.type === 'checkbox'
                                    ? q.correctAnswers && q.correctAnswers.length > 0
                                      ? `Kunci: ${q.correctAnswers.map(i => String.fromCharCode(65 + i)).join(', ')}`
                                      : 'Pilih Kunci Centang'
                                    : q.type === 'short_answer'
                                    ? q.correctAnswerTexts && q.correctAnswerTexts.length > 0
                                      ? `Kunci: ${q.correctAnswerTexts.join(' / ')}`
                                      : 'Isi Kunci Jawaban'
                                    : q.correctAnswer >= 0
                                    ? `Kunci: ${String.fromCharCode(65 + q.correctAnswer)}`
                                    : 'Pilih Kunci Jawaban'}
                                </span>
                              )}
                              <label className="inline-flex items-center gap-1 text-[11px] text-slate-400 bg-slate-900 border border-slate-800 px-2 py-0.5 rounded">
                                <span>Poin:</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={1000}
                                  value={q.points}
                                  onChange={e =>
                                    updateQuestion(idx, {
                                      ...q,
                                      points: Math.max(0, Number(e.target.value) || 0),
                                    })
                                  }
                                  className="w-12 bg-transparent text-white font-mono text-center focus:outline-none"
                                />
                              </label>
                            </div>
                            <button
                              onClick={() => deleteQuestion(idx)}
                              className="text-red-400 hover:text-red-300 text-xs flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Hapus
                            </button>
                          </div>

                          {displayImageSrc && (
                            <div className="relative rounded-lg overflow-hidden border border-slate-800 bg-slate-900/60 p-2.5 max-w-md space-y-2">
                              <img
                                src={displayImageSrc}
                                alt={`Gambar Soal ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className="max-h-52 w-auto object-contain rounded"
                              />
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                {isEmbeddedDataUri ? (
                                  <span className="text-[11px] text-emerald-400 font-medium">
                                    ✓ Gambar tersemat permanen (pasti tampil di Blogspot)
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-amber-300">
                                    Link eksternal — klik &quot;Sematkan ke Blogspot&quot; agar tidak pernah gagal muat
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => updateQuestion(idx, { ...q, imageUrl: undefined })}
                                  className="inline-flex items-center gap-1 text-[11px] text-red-400 hover:text-red-300"
                                >
                                  <X className="w-3 h-3" /> Hapus Gambar
                                </button>
                              </div>
                            </div>
                          )}

                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={q.imageUrl && !q.imageUrl.startsWith('data:') ? q.imageUrl : ''}
                              onChange={e => {
                                const raw = e.target.value.trim();
                                updateQuestion(idx, {
                                  ...q,
                                  imageUrl: raw ? normalizeDriveImageUrl(raw) : undefined,
                                });
                              }}
                              className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-300 text-xs font-mono focus:outline-none focus:border-blue-500"
                              placeholder={isEmbeddedDataUri ? 'Gambar sudah tersemat permanen di skrip Blogspot (klik Hapus Gambar untuk mengganti)' : 'Tempel URL gambar / link Google Drive (https://...) atau unggah gambar'}
                            />
                            {isExternalUrl && q.imageUrl && (
                              <button
                                type="button"
                                disabled={inliningIndex === idx}
                                onClick={() => void handleInlineImageUrl(idx, q.imageUrl!)}
                                className="inline-flex items-center justify-center gap-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap"
                              >
                                {inliningIndex === idx ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <DownloadCloud className="w-3.5 h-3.5" />
                                )}
                                <span>Sematkan ke Blogspot</span>
                              </button>
                            )}
                            <label className="inline-flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap">
                              <ImagePlus className="w-3.5 h-3.5 text-blue-400" />
                              <span>Unggah Gambar</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/gif"
                                className="hidden"
                                onChange={e => {
                                  const file = e.target.files?.[0];
                                  if (file) handleQuestionImageUpload(idx, file);
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          </div>

                          <div>
                            <input
                              type="text"
                              value={q.text}
                              onChange={e => updateQuestion(idx, { ...q, text: e.target.value })}
                              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm"
                              placeholder="Tulis pertanyaan..."
                            />
                          </div>
                          {q.options.length > 0 ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {q.options.map((opt, optIdx) => {
                                const isCheckbox = q.type === 'checkbox';
                                const isSelectedKey = isCheckbox
                                  ? Array.isArray(q.correctAnswers) && q.correctAnswers.includes(optIdx)
                                  : q.correctAnswer === optIdx;
                                return (
                                  <div key={optIdx} className="flex items-center gap-2">
                                    {isCheckbox ? (
                                      <input
                                        type="checkbox"
                                        checked={isSelectedKey}
                                        onChange={e => {
                                          const current = Array.isArray(q.correctAnswers) ? q.correctAnswers : [];
                                          const next = e.target.checked
                                            ? [...new Set([...current, optIdx])].sort((a, b) => a - b)
                                            : current.filter(i => i !== optIdx);
                                          updateQuestion(idx, { ...q, correctAnswers: next });
                                        }}
                                        title="Tandai sebagai salah satu Kunci Jawaban"
                                        className="w-4 h-4 text-emerald-600 rounded bg-slate-900 border-slate-700"
                                      />
                                    ) : (
                                      <input
                                        type="radio"
                                        name={`correct-${q.id}`}
                                        checked={isSelectedKey}
                                        onChange={() => updateQuestion(idx, { ...q, correctAnswer: optIdx })}
                                        title="Tandai sebagai Kunci Jawaban"
                                        className="w-4 h-4 text-blue-600 bg-slate-900 border-slate-700"
                                      />
                                    )}
                                    <input
                                      type="text"
                                      value={opt}
                                      onChange={e => {
                                        const newOpts = [...q.options];
                                        newOpts[optIdx] = e.target.value;
                                        updateQuestion(idx, { ...q, options: newOpts });
                                      }}
                                      className={`w-full bg-slate-900 border rounded-lg px-3 py-1.5 text-xs text-white ${
                                        isSelectedKey ? 'border-emerald-500/80 bg-emerald-500/5' : 'border-slate-700'
                                      }`}
                                      placeholder={`Pilihan ${String.fromCharCode(65 + optIdx)}`}
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          ) : q.type === 'short_answer' ? (
                            <div className="space-y-1.5">
                              <label className="block text-[11px] font-semibold text-emerald-300">
                                Kunci Jawaban Isian Singkat (pisahkan dengan tanda | jika ada beberapa jawaban benar)
                              </label>
                              <input
                                type="text"
                                value={(q.correctAnswerTexts || []).join(' | ')}
                                onChange={e => {
                                  const parts = e.target.value
                                    .split('|')
                                    .map(s => s.trim())
                                    .filter(Boolean);
                                  updateQuestion(idx, {
                                    ...q,
                                    correctAnswerTexts: parts.length > 0 ? parts : undefined,
                                  });
                                }}
                                placeholder="Contoh: Jakarta | DKI Jakarta"
                                className="w-full bg-slate-900 border border-emerald-500/40 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-400"
                              />
                            </div>
                          ) : (
                            <p className="text-xs text-slate-400 italic">
                              Soal tipe uraian — siswa mengetik jawaban langsung dan dikirim ke Google Form untuk dinilai guru.
                            </p>
                          )}
                        </div>
                        );
                      })}
                    </div>

                    <div className="flex justify-end pt-4">
                      <button
                        onClick={handleSaveExam}
                        className="bg-blue-600 hover:bg-blue-500 text-white font-medium px-6 py-2.5 rounded-xl text-sm transition-all shadow-lg shadow-blue-600/30"
                      >
                        Simpan Bank Soal
                      </button>
                    </div>
                  </div>
                )}

                {activeTabSub === 'security' && (
                  <div className="space-y-6">
                    <p className="text-sm text-slate-400">
                      Konfigurasikan perlindungan anti-curang yang akan disematkan ke templat Blogspot / skrip ujian siswa.
                    </p>

                    <div className="space-y-4">
                      <label className="flex items-center justify-between p-4 bg-slate-950 border border-slate-800 rounded-xl cursor-pointer hover:border-slate-700">
                        <div>
                          <span className="font-semibold text-white block text-sm">Paksa Layar Penuh (Fullscreen Lock)</span>
                          <span className="text-xs text-slate-400">Siswa wajib masuk fullscreen saat memulai ujian agar tidak bisa membuka aplikasi lain.</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={currentExam.antiCheat.fullscreen}
                          onChange={e => setCurrentExam({
                            ...currentExam,
                            antiCheat: { ...currentExam.antiCheat, fullscreen: e.target.checked }
                          })}
                          className="w-5 h-5 text-blue-600 rounded bg-slate-900 border-slate-700"
                        />
                      </label>

                      <label className="flex items-center justify-between p-4 bg-slate-950 border border-slate-800 rounded-xl cursor-pointer hover:border-slate-700">
                        <div>
                          <span className="font-semibold text-white block text-sm">Blokir Klik Kanan (Right-Click)</span>
                          <span className="text-xs text-slate-400">Mencegah siswa melakukan klik kanan untuk inspect element atau mencopy soal.</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={currentExam.antiCheat.blockRightClick}
                          onChange={e => setCurrentExam({
                            ...currentExam,
                            antiCheat: { ...currentExam.antiCheat, blockRightClick: e.target.checked }
                          })}
                          className="w-5 h-5 text-blue-600 rounded bg-slate-900 border-slate-700"
                        />
                      </label>

                      <label className="flex items-center justify-between p-4 bg-slate-950 border border-slate-800 rounded-xl cursor-pointer hover:border-slate-700">
                        <div>
                          <span className="font-semibold text-white block text-sm">Blokir Salin & Tempel (Copy / Paste)</span>
                          <span className="text-xs text-slate-400">Mencegah siswa menyalin teks soal ke mesin pencari atau aplikasi AI.</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={currentExam.antiCheat.blockCopyPaste}
                          onChange={e => setCurrentExam({
                            ...currentExam,
                            antiCheat: { ...currentExam.antiCheat, blockCopyPaste: e.target.checked }
                          })}
                          className="w-5 h-5 text-blue-600 rounded bg-slate-900 border-slate-700"
                        />
                      </label>

                      <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3">
                        <label className="flex items-center justify-between cursor-pointer">
                          <div>
                            <span className="font-semibold text-white block text-sm">Deteksi Pindah Tab / Buka Window Lain</span>
                            <span className="text-xs text-slate-400">Mendeteksi jika siswa berpindah tab, membuka jendela/aplikasi lain, atau meminimalkan browser.</span>
                          </div>
                          <input
                            type="checkbox"
                            checked={currentExam.antiCheat.detectTabSwitch}
                            onChange={e => setCurrentExam({
                              ...currentExam,
                              antiCheat: { ...currentExam.antiCheat, detectTabSwitch: e.target.checked }
                            })}
                            className="w-5 h-5 text-blue-600 rounded bg-slate-900 border-slate-700"
                          />
                        </label>
                        {currentExam.antiCheat.detectTabSwitch && (
                          <div className="pt-3 border-t border-slate-800 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <span className="text-xs font-semibold text-amber-300 block">Batas Maksimal Peringatan (Maks. 5 Kali)</span>
                                <span className="text-[11px] text-slate-400">Jumlah peringatan pindah tab/window sebelum ujian dikunci atau dihentikan.</span>
                              </div>
                              <select
                                value={Math.min(5, Math.max(1, currentExam.antiCheat.maxTabSwitches || 3))}
                                onChange={e => setCurrentExam({
                                  ...currentExam,
                                  antiCheat: {
                                    ...currentExam.antiCheat,
                                    maxTabSwitches: Math.min(5, Math.max(1, Number(e.target.value)))
                                  }
                                })}
                                className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold text-amber-400 focus:outline-none focus:border-blue-500"
                              >
                                <option value={1}>1 kali peringatan</option>
                                <option value={2}>2 kali peringatan</option>
                                <option value={3}>3 kali peringatan</option>
                                <option value={4}>4 kali peringatan</option>
                                <option value={5}>5 kali peringatan (Maksimal)</option>
                              </select>
                            </div>

                            <div className="pt-3 border-t border-slate-800/80 space-y-3">
                              <label className="flex items-start justify-between gap-3 cursor-pointer">
                                <div>
                                  <span className="text-xs font-semibold text-emerald-300 block">
                                    Kunci Ujian &amp; Minta Persetujuan Guru Saat Limit Tercapai (Rekomendasi)
                                  </span>
                                  <span className="text-[11px] text-slate-400 leading-relaxed block mt-0.5">
                                    Jika aktif, saat batas pelanggaran tercapai ujian <b>tidak langsung disubmit</b> — ujian dijeda dan menunggu keputusan Anda di panel persetujuan di bawah (<b>Setujui Lanjutkan Ujian</b> atau <b>Tolak &amp; Submit Jawaban</b>). Jika dimatikan, jawaban langsung disubmit otomatis.
                                  </span>
                                </div>
                                <input
                                  type="checkbox"
                                  checked={currentExam.antiCheat.requireTeacherApprovalOnLimit !== false}
                                  onChange={e => setCurrentExam({
                                    ...currentExam,
                                    antiCheat: {
                                      ...currentExam.antiCheat,
                                      requireTeacherApprovalOnLimit: e.target.checked
                                    }
                                  })}
                                  className="w-5 h-5 mt-0.5 text-emerald-600 rounded bg-slate-900 border-slate-700 shrink-0"
                                />
                              </label>

                              {currentExam.antiCheat.requireTeacherApprovalOnLimit !== false && (
                                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                  <div>
                                    <span className="text-xs font-semibold text-blue-300 block">
                                      Kode Persetujuan Guru / Pengawas (untuk Blogspot &amp; Pengawas di Lokasi)
                                    </span>
                                    <span className="text-[11px] text-slate-400">
                                      Masukkan kode ini pada layar kunci siswa di Blogspot untuk menyetujui lanjut ujian atau menolak &amp; submit.
                                    </span>
                                  </div>
                                  <input
                                    type="text"
                                    value={currentExam.antiCheat.teacherUnlockCode || 'GURU2026'}
                                    onChange={e => setCurrentExam({
                                      ...currentExam,
                                      antiCheat: {
                                        ...currentExam.antiCheat,
                                        teacherUnlockCode: e.target.value.toUpperCase().replace(/\s+/g, '').slice(0, 16)
                                      }
                                    })}
                                    placeholder="GURU2026"
                                    className="bg-slate-950 border border-blue-500/40 rounded-lg px-3 py-1.5 text-xs font-mono font-bold text-blue-300 tracking-wider w-full sm:w-40 text-center focus:outline-none focus:border-blue-400"
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Live Teacher Approval / Rejection Panel for Students who hit Tab Limit */}
                      <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden">
                        <div className="px-4 py-3.5 bg-slate-900/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Lock className="w-4 h-4 text-amber-400" />
                            <span className="text-sm font-bold text-white">
                              Persetujuan &amp; Penolakan Pelanggaran Tab Siswa
                            </span>
                            {currentExamPendingCount > 0 && (
                              <span className="bg-red-600 text-white text-[11px] font-bold px-2 py-0.5 rounded-full">
                                {currentExamPendingCount} Menunggu
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void loadViolationRequests(false)}
                            disabled={isRefreshingRequests}
                            className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg transition-all"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingRequests ? 'animate-spin' : ''}`} />
                            <span>Segarkan</span>
                          </button>
                        </div>

                        <div className="p-4 space-y-3">
                          {violationRequests.length === 0 ? (
                            <div className="text-center py-6 text-xs text-slate-400 space-y-1">
                              <p className="font-medium text-slate-300">Belum ada siswa yang mencapai batas pelanggaran tab.</p>
                              <p>
                                Saat siswa mencapai batas pelanggaran pada ujian aktif, permintaan izin mereka akan muncul otomatis di sini agar Anda dapat <b>Menyetujui Lanjutkan Ujian</b> atau <b>Menolak &amp; Submit Jawaban</b>.
                              </p>
                            </div>
                          ) : (
                            violationRequests.map(req => {
                              const isPending = req.status === 'pending';
                              const isApproved = req.status === 'approved';
                              const isDeciding = decidingId === req.id;
                              return (
                                <div
                                  key={req.id}
                                  className={`p-4 rounded-xl border space-y-3 ${
                                    isPending
                                      ? 'bg-amber-500/10 border-amber-500/40'
                                      : isApproved
                                      ? 'bg-emerald-500/5 border-emerald-500/30'
                                      : 'bg-red-500/5 border-red-500/30'
                                  }`}
                                >
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                      <div className="flex items-center flex-wrap gap-2">
                                        <span className="font-bold text-white text-sm">{req.studentName}</span>
                                        <span className="text-xs font-mono bg-slate-900 text-slate-300 px-2 py-0.5 rounded border border-slate-700">
                                          No. Ujian: {req.studentId}
                                        </span>
                                        <span className="text-xs text-slate-400">{req.studentClass}</span>
                                      </div>
                                      <p className="text-[11px] text-slate-400 mt-1">
                                        Ujian: <b className="text-slate-200">{req.examTitle}</b> • Pelanggaran:{' '}
                                        <b className="text-red-400">{req.violations}/{req.maxViolations}</b> • Terjawab:{' '}
                                        <b className="text-emerald-400">{req.answeredCount}/{req.totalQuestions}</b>
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <span
                                        className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                                          isPending
                                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                            : isApproved
                                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                            : 'bg-red-500/20 text-red-300 border border-red-500/40'
                                        }`}
                                      >
                                        {isPending
                                          ? 'Menunggu Keputusan Guru'
                                          : isApproved
                                          ? 'Disetujui Melanjutkan'
                                          : 'Ditolak & Disubmit'}
                                      </span>
                                      {!isPending && (
                                        <button
                                          type="button"
                                          onClick={() => void handleClearViolationRequest(req.id)}
                                          title="Hapus dari daftar"
                                          className="text-slate-500 hover:text-slate-300 p-1"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  {isPending && (
                                    <div className="space-y-2.5 pt-2 border-t border-slate-800/70">
                                      <input
                                        type="text"
                                        value={decisionNotes[req.id] || ''}
                                        onChange={e =>
                                          setDecisionNotes(prev => ({ ...prev, [req.id]: e.target.value }))
                                        }
                                        placeholder="Catatan guru (opsional, misal: Izinkan lanjut 1x lagi / Terbukti membuka browser lain)"
                                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                                      />
                                      <div className="flex flex-wrap gap-2">
                                        <button
                                          type="button"
                                          disabled={isDeciding}
                                          onClick={() => void handleViolationDecision(req.id, 'approved')}
                                          className="flex-1 flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold px-4 py-2 rounded-lg text-xs transition-all"
                                        >
                                          <CheckCircle2 className="w-4 h-4" />
                                          <span>Setujui Lanjutkan Ujian</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isDeciding}
                                          onClick={() => void handleViolationDecision(req.id, 'rejected')}
                                          className="flex-1 flex items-center justify-center gap-1.5 bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white font-bold px-4 py-2 rounded-lg text-xs transition-all"
                                        >
                                          <XCircle className="w-4 h-4" />
                                          <span>Tolak &amp; Submit Jawaban</span>
                                        </button>
                                      </div>
                                    </div>
                                  )}

                                  {!isPending && req.teacherNote && (
                                    <p className="text-[11px] text-slate-300 italic">
                                      Catatan Guru: {req.teacherNote}
                                    </p>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>

                      <label className="flex items-center justify-between p-4 bg-slate-950 border border-slate-800 rounded-xl cursor-pointer hover:border-slate-700">
                        <div>
                          <span className="font-semibold text-white block text-sm">Wake Lock (Layar Tidak Redup / Mati)</span>
                          <span className="text-xs text-slate-400">Menjaga layar perangkat siswa tetap menyala selama ujian berlangsung.</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={currentExam.antiCheat.keepAwake}
                          onChange={e => setCurrentExam({
                            ...currentExam,
                            antiCheat: { ...currentExam.antiCheat, keepAwake: e.target.checked }
                          })}
                          className="w-5 h-5 text-blue-600 rounded bg-slate-900 border-slate-700"
                        />
                      </label>

                      <label className="flex items-center justify-between p-4 bg-slate-950 border border-slate-800 rounded-xl cursor-pointer hover:border-slate-700">
                        <div>
                          <span className="font-semibold text-white block text-sm">Acak Nomor &amp; Urutan Soal per Siswa</span>
                          <span className="text-xs text-slate-400">Setiap siswa (berdasarkan Nomor Ujian) mendapatkan urutan nomor soal yang berbeda secara unik.</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={currentExam.antiCheat.shuffleQuestions}
                          onChange={e => setCurrentExam({
                            ...currentExam,
                            antiCheat: { ...currentExam.antiCheat, shuffleQuestions: e.target.checked }
                          })}
                          className="w-5 h-5 text-blue-600 rounded bg-slate-900 border-slate-700"
                        />
                      </label>

                      <label className="flex items-center justify-between p-4 bg-slate-950 border border-slate-800 rounded-xl cursor-pointer hover:border-slate-700">
                        <div>
                          <span className="font-semibold text-white block text-sm">Tampilkan Soal Satu per Satu (Sebelumnya &amp; Berikutnya)</span>
                          <span className="text-xs text-slate-400">Menampilkan 1 soal per layar dilengkapi tombol navigasi Sebelumnya, Berikutnya, dan peta nomor soal.</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={currentExam.antiCheat.oneQuestionPerPage}
                          onChange={e => setCurrentExam({
                            ...currentExam,
                            antiCheat: { ...currentExam.antiCheat, oneQuestionPerPage: e.target.checked }
                          })}
                          className="w-5 h-5 text-blue-600 rounded bg-slate-900 border-slate-700"
                        />
                      </label>
                    </div>

                    <div className="flex justify-end pt-4">
                      <button
                        onClick={handleSaveExam}
                        className="bg-blue-600 hover:bg-blue-500 text-white font-medium px-6 py-2.5 rounded-xl text-sm transition-all shadow-lg shadow-blue-600/30"
                      >
                        Simpan Pengaturan Keamanan
                      </button>
                    </div>
                  </div>
                )}

                {activeTabSub === 'submissions' && (
                  <div className="space-y-6">
                    <div className="bg-slate-950 border border-slate-800 p-6 rounded-2xl">
                      <h4 className="font-bold text-white mb-2">Sinkronisasi Google Sheets & Google Form</h4>
                      <p className="text-sm text-slate-400 mb-4">
                        Setiap jawaban siswa di Google Form secara otomatis terekam di Google Sheets yang terhubung di bawah ini. Anda dapat membuka spreadsheet untuk merekap nilai akhir.
                      </p>
                      <div className="flex items-center gap-3">
                        <input
                          type="text"
                          readOnly
                          value={currentExam.googleSheetUrl}
                          className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-xs font-mono text-blue-400"
                        />
                        <a
                          href="https://sheets.google.com"
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all"
                        >
                          <ExternalLink className="w-4 h-4" /> Buka Sheets
                        </a>
                      </div>
                    </div>

                    <div className="border border-slate-800 rounded-xl overflow-hidden">
                      <div className="bg-slate-950 px-4 py-3 border-b border-slate-800 flex justify-between items-center">
                        <span className="text-xs font-semibold text-slate-300 uppercase">Simulasi Daftar Siswa Selesai Ujian</span>
                        <span className="text-xs bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded-full">Real-time sinkron</span>
                      </div>
                      <div className="p-8 text-center text-slate-500">
                        <p className="text-sm">Belum ada data siswa yang masuk untuk ujian ini. Silakan gunakan menu <span className="text-blue-400 font-semibold">Simulator Siswa</span> untuk menguji pengerjaan soal.</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center">
              <p className="text-slate-400">Belum ada ujian yang dipilih. Silakan buat atau pilih dari daftar di sebelah kiri.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
