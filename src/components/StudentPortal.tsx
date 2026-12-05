import React, { useState, useEffect, useRef } from 'react';
import { AnswerValue, Exam, Question, StudentSubmission, ViolationApprovalStatus } from '../types';
import { shuffleQuestionsForStudent, getStudentPacketCode } from '../utils/shuffle';
import {
  checkStudentSubmissionInGoogleSheet,
  extractGoogleSheetId,
  fetchQuestionsFromGoogleForm,
  getDisplayImageUrl,
  isPlaceholderGoogleFormUrl,
  submitAnswersToGoogleForm,
  submitAnswersToGoogleSheetWebhook,
} from '../utils/googleFormApi';
import {
  createViolationApprovalRequest,
  getViolationRequestStatus,
} from '../utils/violationApprovalApi';
import { evaluateExamAnswers } from '../utils/examScoring';
import { Key, Clock, ShieldAlert, CheckCircle2, AlertTriangle, Monitor, Play, Award, LogOut, ChevronLeft, ChevronRight, Shuffle, Loader2, Maximize2, Lock, RotateCcw, XCircle } from 'lucide-react';

const SUBMITTED_STORAGE_KEY = 'cbt_submitted_registry_v1';
const ACTIVE_SESSION_PREFIX = 'cbt_active_session_v1_';

interface SavedExamSession {
  examId: string;
  studentName: string;
  studentId: string;
  studentClass: string;
  studentEmail?: string;
  startedAt: number;
  currentIndex: number;
  answers: Record<string, AnswerValue>;
  tabSwitches: number;
  isViolationLocked?: boolean;
  approvalRequestId?: string | null;
}

function getSessionKey(examId: string): string {
  return `${ACTIVE_SESSION_PREFIX}${examId}`;
}

function loadSavedSession(examId: string): SavedExamSession | null {
  if (!examId) return null;
  try {
    const raw = localStorage.getItem(getSessionKey(examId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedExamSession>;
    if (
      !parsed ||
      typeof parsed.studentId !== 'string' ||
      !parsed.studentId.trim() ||
      typeof parsed.startedAt !== 'number'
    ) {
      return null;
    }
    return {
      examId,
      studentName: typeof parsed.studentName === 'string' ? parsed.studentName : '',
      studentId: parsed.studentId,
      studentClass: typeof parsed.studentClass === 'string' ? parsed.studentClass : '',
      startedAt: parsed.startedAt,
      currentIndex: typeof parsed.currentIndex === 'number' && parsed.currentIndex >= 0 ? parsed.currentIndex : 0,
      answers: parsed.answers && typeof parsed.answers === 'object' ? parsed.answers : {},
      tabSwitches: typeof parsed.tabSwitches === 'number' && parsed.tabSwitches >= 0 ? parsed.tabSwitches : 0,
      isViolationLocked: Boolean(parsed.isViolationLocked),
      approvalRequestId: typeof parsed.approvalRequestId === 'string' ? parsed.approvalRequestId : null,
    };
  } catch {
    return null;
  }
}

function saveActiveSession(session: SavedExamSession) {
  try {
    localStorage.setItem(getSessionKey(session.examId), JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

function clearActiveSession(examId: string) {
  if (!examId) return;
  try {
    localStorage.removeItem(getSessionKey(examId));
  } catch {
    // ignore
  }
}

function loadSubmittedRegistry(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(SUBMITTED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function saveSubmittedRegistry(next: Record<string, boolean>) {
  try {
    localStorage.setItem(SUBMITTED_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

interface StudentPortalProps {
  exams: Exam[];
  selectedExamForSim?: Exam | null;
  onUpdateExam?: (exam: Exam) => void;
}

export const StudentPortal: React.FC<StudentPortalProps> = ({ exams, selectedExamForSim, onUpdateExam }) => {
  const [selectedExamId, setSelectedExamId] = useState<string>(selectedExamForSim?.id || exams[0]?.id || '');
  const currentExam = exams.find(e => e.id === selectedExamId) || exams[0];

  const [studentName, setStudentName] = useState<string>('');
  const [studentId, setStudentId] = useState<string>('');
  const [studentClass, setStudentClass] = useState<string>('');
  const [studentEmail, setStudentEmail] = useState<string>('');
  const [enteredToken, setEnteredToken] = useState<string>('');
  const [isExamStarted, setIsExamStarted] = useState<boolean>(false);
  const [isFinished, setIsFinished] = useState<boolean>(false);
  const [isExited, setIsExited] = useState<boolean>(false);

  // Shuffled questions state unique per student session
  const [shuffledQuestions, setShuffledQuestions] = useState<Question[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [packetCode, setPacketCode] = useState<string>('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [loadingMessage, setLoadingMessage] = useState<string>('');
  const [isLoadingForm, setIsLoadingForm] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isRetryingSubmit, setIsRetryingSubmit] = useState<boolean>(false);
  const [showSubmitModal, setShowSubmitModal] = useState<boolean>(false);
  const [autoSubmitReason, setAutoSubmitReason] = useState<string | null>(null);

  // Track submitted students persistently across reloads (1 submission per NIS per Exam)
  const [submittedRegistry, setSubmittedRegistry] = useState<Record<string, boolean>>(() =>
    loadSubmittedRegistry()
  );

  // Timer & Anti cheat state
  const [remainingSeconds, setRemainingSeconds] = useState<number>(currentExam ? currentExam.durationMinutes * 60 : 3600);
  const [examStartedAt, setExamStartedAt] = useState<number | null>(null);
  const [savedSession, setSavedSession] = useState<SavedExamSession | null>(null);
  const [tabSwitches, setTabSwitches] = useState<number>(0);
  const [showWarningBanner, setShowWarningBanner] = useState<boolean>(false);
  const [isFullscreenActive, setIsFullscreenActive] = useState<boolean>(false);
  const [needsFullscreenResume, setNeedsFullscreenResume] = useState<boolean>(false);
  const [isViolationLocked, setIsViolationLocked] = useState<boolean>(false);
  const [approvalRequestId, setApprovalRequestId] = useState<string | null>(null);
  const [approvalStatus, setApprovalStatus] = useState<ViolationApprovalStatus>('pending');
  const [approvalTeacherNote, setApprovalTeacherNote] = useState<string | null>(null);
  const [proctorPinInput, setProctorPinInput] = useState<string>('');
  const [proctorPinError, setProctorPinError] = useState<string | null>(null);
  const [showProctorPinForm, setShowProctorPinForm] = useState<boolean>(false);
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const [submissionResult, setSubmissionResult] = useState<StudentSubmission | null>(null);
  const lastViolationTimeRef = useRef<number>(0);
  const submissionLockRef = useRef<boolean>(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  // Refs to ensure auto-submit callbacks always read latest answers & state
  const latestStateRef = useRef({
    answers,
    shuffledQuestions,
    remainingSeconds,
    tabSwitches,
    studentName,
    studentId,
    studentClass,
    studentEmail,
    currentExam,
    isViolationLocked,
  });
  latestStateRef.current = {
    answers,
    shuffledQuestions,
    remainingSeconds,
    tabSwitches,
    studentName,
    studentId,
    studentClass,
    studentEmail,
    currentExam,
    isViolationLocked,
  };

  useEffect(() => {
    if (selectedExamForSim?.id) {
      setSelectedExamId(selectedExamForSim.id);
    }
  }, [selectedExamForSim]);

  useEffect(() => {
    if (currentExam && !isExamStarted) {
      setRemainingSeconds(currentExam.durationMinutes * 60);
      const found = loadSavedSession(currentExam.id);
      if (found) {
        const reg = { ...loadSubmittedRegistry(), ...submittedRegistry };
        const key = `${currentExam.id}_${found.studentId.trim().toLowerCase()}`;
        if (reg[key]) {
          clearActiveSession(currentExam.id);
          setSavedSession(null);
        } else {
          setSavedSession(found);
        }
      } else {
        setSavedSession(null);
      }
    }
  }, [selectedExamId, currentExam, isExamStarted, submittedRegistry]);

  // Auto-save studentAnswers, currentIndex, startedAt, and lock state whenever they change during an active exam
  useEffect(() => {
    if (!isExamStarted || isFinished || isExited || !currentExam || !examStartedAt || !studentId.trim()) {
      return;
    }
    saveActiveSession({
      examId: currentExam.id,
      studentName,
      studentId,
      studentClass,
      studentEmail,
      startedAt: examStartedAt,
      currentIndex: currentQuestionIndex,
      answers,
      tabSwitches,
      isViolationLocked,
      approvalRequestId,
    });
  }, [
    isExamStarted,
    isFinished,
    isExited,
    currentExam,
    examStartedAt,
    studentName,
    studentId,
    studentClass,
    studentEmail,
    currentQuestionIndex,
    answers,
    tabSwitches,
    isViolationLocked,
    approvalRequestId,
  ]);

  // Warn student before accidentally closing/refreshing tab while exam is active
  useEffect(() => {
    if (!isExamStarted || isFinished || isExited) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isExamStarted, isFinished, isExited]);

  // Poll teacher approval/rejection decision while locked at tab-switch limit
  useEffect(() => {
    if (!isExamStarted || isFinished || isExited || !isViolationLocked || !approvalRequestId) {
      return;
    }
    let cancelled = false;

    const checkStatus = async () => {
      const result = await getViolationRequestStatus(approvalRequestId);
      if (cancelled || !result) return;
      if (result.teacherNote) {
        setApprovalTeacherNote(result.teacherNote);
      }
      if (result.status === 'approved') {
        setApprovalStatus('approved');
      } else if (result.status === 'rejected') {
        setApprovalStatus('rejected');
        handleAutoSubmit(
          result.teacherNote
            ? `Permintaan melanjutkan ujian ditolak oleh guru (${result.teacherNote}). Jawaban Anda otomatis dikumpulkan.`
            : 'Permintaan melanjutkan ujian ditolak oleh guru karena mencapai batas pelanggaran membuka tab. Jawaban Anda otomatis dikumpulkan.'
        );
      }
    };

    void checkStatus();
    const interval = setInterval(() => {
      void checkStatus();
    }, 2000);

    const onStorage = () => {
      void checkStatus();
    };
    window.addEventListener('storage', onStorage);

    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener('storage', onStorage);
    };
  }, [isExamStarted, isFinished, isExited, isViolationLocked, approvalRequestId]);

  const requestScreenWakeLock = () => {
    if (currentExam?.antiCheat.keepAwake && 'wakeLock' in navigator) {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      nav.wakeLock?.request('screen').then(sentinel => {
        wakeLockRef.current = sentinel;
      }).catch(() => {});
    }
  };

  const enterFullscreenAndWakeLock = () => {
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
    if (req) {
      Promise.resolve(req.call(docEl))
        .then(() => {
          setIsFullscreenActive(true);
          setNeedsFullscreenResume(false);
        })
        .catch(() => {
          setNeedsFullscreenResume(false);
        });
    } else {
      setNeedsFullscreenResume(false);
    }
    requestScreenWakeLock();
  };

  // Active anti-cheat protection (right-click, copy/paste, wake lock)
  useEffect(() => {
    if (!isExamStarted || isFinished || isExited || !currentExam) return;

    const preventContext = (e: MouseEvent) => e.preventDefault();
    const preventCopy = (e: ClipboardEvent) => e.preventDefault();

    if (currentExam.antiCheat.blockRightClick) {
      document.addEventListener('contextmenu', preventContext);
    }
    if (currentExam.antiCheat.blockCopyPaste) {
      document.addEventListener('copy', preventCopy);
      document.addEventListener('paste', preventCopy);
      document.addEventListener('cut', preventCopy);
    }
    requestScreenWakeLock();

    return () => {
      document.removeEventListener('contextmenu', preventContext);
      document.removeEventListener('copy', preventCopy);
      document.removeEventListener('paste', preventCopy);
      document.removeEventListener('cut', preventCopy);
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [isExamStarted, isFinished, isExited, currentExam]);

  // Timer interval (paused while waiting for teacher violation approval)
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (isExamStarted && !isFinished && !isExited && !isViolationLocked) {
      interval = setInterval(() => {
        setRemainingSeconds(prev => {
          if (prev <= 1) {
            if (interval) clearInterval(interval);
            handleAutoSubmit('Waktu ujian telah habis. Jawaban Anda otomatis dikumpulkan.');
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isExamStarted, isFinished, isExited, isViolationLocked]);

  // Anti-cheat tab/window switch & fullscreen recovery listeners
  useEffect(() => {
    if (!isExamStarted || isFinished || isExited || !currentExam) return;

    let blurTimer: ReturnType<typeof setTimeout> | null = null;

    const triggerViolationLock = (nextCount: number, maxAllowed: number) => {
      const state = latestStateRef.current;
      const answeredCount = state.shuffledQuestions.filter(q => isQuestionAnswered(q, state.answers)).length;
      setIsViolationLocked(true);
      setApprovalStatus('pending');
      setApprovalTeacherNote(null);
      setProctorPinInput('');
      setProctorPinError(null);
      setShowProctorPinForm(false);
      setNeedsFullscreenResume(false);

      void createViolationApprovalRequest({
        examId: currentExam.id,
        examTitle: currentExam.title,
        studentName: state.studentName,
        studentId: state.studentId,
        studentClass: state.studentClass,
        violations: nextCount,
        maxViolations: maxAllowed,
        answeredCount,
        totalQuestions: state.shuffledQuestions.length,
      }).then(req => {
        setApprovalRequestId(req.id);
      });
    };

    const recordViolation = () => {
      if (!currentExam.antiCheat.detectTabSwitch) return;
      if (latestStateRef.current.isViolationLocked) return;
      const now = Date.now();
      if (now - lastViolationTimeRef.current < 1500) return;
      lastViolationTimeRef.current = now;

      setTabSwitches(prev => {
        const nextCount = prev + 1;
        setShowWarningBanner(true);
        const maxAllowed = Math.min(5, Math.max(1, currentExam.antiCheat.maxTabSwitches || 3));
        if (nextCount >= maxAllowed) {
          if (currentExam.antiCheat.requireTeacherApprovalOnLimit !== false) {
            triggerViolationLock(nextCount, maxAllowed);
          } else {
            handleAutoSubmit(
              `Ujian dihentikan otomatis karena terdeteksi membuka tab atau window lain sebanyak ${maxAllowed} kali.`
            );
          }
        }
        return nextCount;
      });
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        recordViolation();
      } else {
        requestScreenWakeLock();
        const currentlyFullscreen = Boolean(document.fullscreenElement);
        setIsFullscreenActive(currentlyFullscreen);
        if (currentExam.antiCheat.fullscreen && !currentlyFullscreen && !latestStateRef.current.isViolationLocked) {
          setNeedsFullscreenResume(true);
        }
      }
    };

    const handleWindowBlur = () => {
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        if (!document.hasFocus()) {
          recordViolation();
        }
      }, 150);
    };

    const handleFullscreenChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreenActive(active);
      if (!active && currentExam.antiCheat.fullscreen && !latestStateRef.current.isViolationLocked) {
        setNeedsFullscreenResume(true);
      } else if (active) {
        setNeedsFullscreenResume(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      if (blurTimer) clearTimeout(blurTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [isExamStarted, isFinished, isExited, currentExam]);

  const isQuestionAnswered = (q: Question, ansMap: Record<string, AnswerValue>): boolean => {
    const val = ansMap[q.id];
    if (val === undefined) return false;
    if (Array.isArray(val)) return val.length > 0;
    if (typeof val === 'string') return val.trim().length > 0;
    return true;
  };

  const markStudentSubmitted = (examId: string, nis: string) => {
    const key = `${examId}_${nis.trim().toLowerCase()}`;
    setSubmittedRegistry(prev => {
      const next = { ...prev, [key]: true };
      saveSubmittedRegistry(next);
      return next;
    });
  };

  const handleCloseExamToLogin = () => {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
    if (currentExam) {
      clearActiveSession(currentExam.id);
    }
    submissionLockRef.current = false;
    setIsFullscreenActive(false);
    setNeedsFullscreenResume(false);
    setShowWarningBanner(false);
    setShowSubmitModal(false);
    setIsViolationLocked(false);
    setApprovalRequestId(null);
    setApprovalStatus('pending');
    setApprovalTeacherNote(null);
    setExamStartedAt(null);
    setSavedSession(null);
    setAutoSubmitReason(null);
    setIsExited(false);
    setIsFinished(false);
    setIsExamStarted(false);
    setSubmissionResult(null);
    setStudentName('');
    setStudentId('');
    setStudentClass('');
    setEnteredToken('');
    setAnswers({});
    setTabSwitches(0);
    setLoginError(null);
    setLoginNotice(
      'Ujian sebelumnya telah ditutup dan jawaban telah tersimpan. Setiap Nomor Ujian hanya dapat mengikuti ujian 1 (satu) kali.'
    );
  };

  const handleResumeAfterApproval = () => {
    setTabSwitches(0);
    lastViolationTimeRef.current = 0;
    setShowWarningBanner(false);
    setIsViolationLocked(false);
    setApprovalRequestId(null);
    setApprovalStatus('pending');
    setApprovalTeacherNote(null);
    setProctorPinInput('');
    setProctorPinError(null);
    setShowProctorPinForm(false);
    if (currentExam?.antiCheat.fullscreen) {
      enterFullscreenAndWakeLock();
    } else {
      requestScreenWakeLock();
    }
  };

  const handleDirectProctorDecision = (decision: 'approved' | 'rejected') => {
    if (!currentExam) return;
    const expectedCode = (currentExam.antiCheat.teacherUnlockCode || 'GURU2026').trim().toUpperCase();
    if (proctorPinInput.trim().toUpperCase() !== expectedCode) {
      setProctorPinError('Kode persetujuan pengawas salah. Periksa di Dashboard Guru -> Keamanan & Anti-Curang.');
      return;
    }
    setProctorPinError(null);
    if (decision === 'approved') {
      setApprovalStatus('approved');
      setApprovalTeacherNote('Disetujui langsung oleh pengawas.');
    } else {
      setApprovalStatus('rejected');
      handleAutoSubmit(
        'Permintaan melanjutkan ujian ditolak oleh pengawas karena mencapai batas pelanggaran membuka tab. Jawaban Anda otomatis dikumpulkan.'
      );
    }
  };

  const handleResumeSavedSession = () => {
    if (!currentExam || !savedSession) return;
    const reg = { ...loadSubmittedRegistry(), ...submittedRegistry };
    const key = `${currentExam.id}_${savedSession.studentId.trim().toLowerCase()}`;
    if (reg[key]) {
      clearActiveSession(currentExam.id);
      setSavedSession(null);
      setLoginError(`Nomor Ujian ${savedSession.studentId} sudah menyelesaikan ujian ini.`);
      return;
    }

    const qList = currentExam.antiCheat.shuffleQuestions
      ? shuffleQuestionsForStudent(currentExam.questions, currentExam.id, savedSession.studentId)
      : [...currentExam.questions];

    const elapsedSec = Math.floor((Date.now() - savedSession.startedAt) / 1000);
    const totalSec = currentExam.durationMinutes * 60;
    const leftSec = Math.max(1, totalSec - Math.max(0, elapsedSec));

    submissionLockRef.current = false;
    setStudentName(savedSession.studentName);
    setStudentId(savedSession.studentId);
    setStudentClass(savedSession.studentClass);
    setShuffledQuestions(qList);
    setPacketCode(
      currentExam.antiCheat.shuffleQuestions
        ? getStudentPacketCode(currentExam.id, savedSession.studentId)
        : ''
    );
    setCurrentQuestionIndex(Math.min(savedSession.currentIndex, Math.max(0, qList.length - 1)));
    setAnswers(savedSession.answers);
    setTabSwitches(savedSession.tabSwitches);
    setExamStartedAt(savedSession.startedAt);
    setRemainingSeconds(leftSec);
    setShowWarningBanner(savedSession.tabSwitches > 0);
    setIsViolationLocked(Boolean(savedSession.isViolationLocked));
    setApprovalRequestId(savedSession.approvalRequestId || null);
    setApprovalStatus('pending');
    setNeedsFullscreenResume(false);
    setShowSubmitModal(false);
    setAutoSubmitReason(null);
    setLoginError(null);
    setLoginNotice(null);

    if (currentExam.antiCheat.fullscreen && !savedSession.isViolationLocked && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen()
        .then(() => setIsFullscreenActive(true))
        .catch(() => setIsFullscreenActive(false));
    }

    setIsExamStarted(true);
  };

  const handleDiscardSavedSession = () => {
    if (!currentExam) return;
    clearActiveSession(currentExam.id);
    setSavedSession(null);
  };

  const handleStartExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginNotice(null);

    if (!studentName.trim() || !studentId.trim() || !studentClass.trim()) {
      setLoginError('Mohon lengkapi Nama Lengkap, Nomor Ujian, dan Kelas terlebih dahulu.');
      return;
    }
    if (enteredToken.trim().toUpperCase() !== currentExam.token.toUpperCase()) {
      setLoginError('Token Ujian salah! Silakan periksa kembali token dari guru/pengawas.');
      return;
    }

    // 1. Check local browser lock (persisted in localStorage)
    const submissionKey = `${currentExam.id}_${studentId.trim().toLowerCase()}`;
    const latestRegistry = { ...loadSubmittedRegistry(), ...submittedRegistry };
    if (latestRegistry[submissionKey]) {
      setLoginError(
        `Nomor Ujian ${studentId.trim()} (${studentName.trim()}) sudah pernah mengirimkan jawaban untuk ujian ini. Setiap siswa hanya dapat mengikuti ujian 1 (satu) kali.`
      );
      return;
    }

    // 2. Check live Google Sheets record if a real Google Sheet URL is linked
    if (extractGoogleSheetId(currentExam.googleSheetUrl)) {
      setIsLoadingForm(true);
      setLoadingMessage('Memeriksa data riwayat ujian di Google Sheets...');
      try {
        const sheetCheck = await checkStudentSubmissionInGoogleSheet(
          currentExam.googleSheetUrl,
          studentId.trim()
        );
        if (sheetCheck.checked && sheetCheck.alreadySubmitted) {
          markStudentSubmitted(currentExam.id, studentId.trim());
          setIsLoadingForm(false);
          setLoadingMessage('');
          setLoginError(sheetCheck.message);
          return;
        }
      } catch {
        // Fallback cleanly to local lock if Sheets is temporarily unreachable
      } finally {
        setIsLoadingForm(false);
        setLoadingMessage('');
      }
    }

    let examToUse = currentExam;

    // Auto-fetch real Google Form questions if a real Google Form URL is configured and not yet synced
    const hasRealGoogleFormUrl = !isPlaceholderGoogleFormUrl(currentExam.googleFormUrl);
    const hasAnyMappedEntry = currentExam.questions.some(q => Boolean(q.entryId));
    const needsSync =
      hasRealGoogleFormUrl &&
      (currentExam.syncedFormUrl !== currentExam.googleFormUrl || !currentExam.formActionUrl || !hasAnyMappedEntry);

    if (needsSync) {
      setIsLoadingForm(true);
      setLoadingMessage('Mengambil soal & gambar dari Google Form...');
      try {
        const fetched = await fetchQuestionsFromGoogleForm(currentExam.googleFormUrl);
        examToUse = {
          ...currentExam,
          googleFormUrl: fetched.embedUrl,
          formActionUrl: fetched.actionUrl,
          formFbzx: fetched.fbzx,
          collectsEmail: fetched.collectsEmail,
          sectionCount: fetched.sectionCount,
          identityFields: fetched.identityFields,
          syncedFormUrl: fetched.embedUrl,
          lastSyncedAt: new Date().toISOString(),
          questions: fetched.questions,
        };
        onUpdateExam?.(examToUse);
      } catch (err) {
        setIsLoadingForm(false);
        setLoadingMessage('');
        setLoginError(
          err instanceof Error
            ? `Gagal memuat soal dari Google Form: ${err.message}`
            : 'Gagal memuat soal dari Google Form.'
        );
        return;
      } finally {
        setIsLoadingForm(false);
        setLoadingMessage('');
      }
    }

    // Deterministically shuffle questions uniquely per student NIS if enabled
    const qList = examToUse.antiCheat.shuffleQuestions
      ? shuffleQuestionsForStudent(examToUse.questions, examToUse.id, studentId)
      : [...examToUse.questions];

    submissionLockRef.current = false;
    setShuffledQuestions(qList);
    setPacketCode(
      examToUse.antiCheat.shuffleQuestions
        ? getStudentPacketCode(examToUse.id, studentId)
        : ''
    );
    setCurrentQuestionIndex(0);
    setAnswers({});
    setTabSwitches(0);
    lastViolationTimeRef.current = 0;
    setShowWarningBanner(false);
    setNeedsFullscreenResume(false);
    setIsViolationLocked(false);
    setApprovalRequestId(null);
    setApprovalStatus('pending');
    setApprovalTeacherNote(null);
    setShowSubmitModal(false);
    setAutoSubmitReason(null);
    setExamStartedAt(Date.now());
    setRemainingSeconds(examToUse.durationMinutes * 60);

    // Request Fullscreen if enabled
    if (examToUse.antiCheat.fullscreen && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen()
        .then(() => setIsFullscreenActive(true))
        .catch(() => setIsFullscreenActive(false));
    }

    setIsExamStarted(true);
  };

  const handleAutoSubmit = (reason?: string) => {
    if (reason) setAutoSubmitReason(reason);
    void calculateScoreAndSubmit(true);
  };

  const calculateScoreAndSubmit = async (forceAutoSubmit = false) => {
    if (submissionLockRef.current) return;
    submissionLockRef.current = true;

    const {
      answers: latestAnswers,
      shuffledQuestions: latestQuestions,
      remainingSeconds: latestRemaining,
      tabSwitches: latestSwitches,
      studentName: latestName,
      studentId: latestId,
      studentClass: latestClass,
      studentEmail: latestEmail,
      currentExam: latestExam,
    } = latestStateRef.current;

    if (!latestExam) {
      submissionLockRef.current = false;
      return;
    }

    setIsSubmitting(true);

    // Lock immediately in localStorage so refreshing during submission cannot retake
    markStudentSubmitted(latestExam.id, latestId);

    const totalQuestions = latestQuestions.length;
    const answeredCount = latestQuestions.filter(q => isQuestionAnswered(q, latestAnswers)).length;
    const evalSummary = evaluateExamAnswers(latestQuestions, latestAnswers);
    const { hasAnswerKeys, correctCount, gradedCount, score } = evalSummary;
    const timeSpent = Math.max(0, latestExam.durationMinutes * 60 - latestRemaining);

    let googleFormSubmitted: boolean | undefined;
    let googleFormSubmitMessage: string | undefined;
    let googleSheetSubmitted: boolean | undefined;
    let googleSheetSubmitMessage: string | undefined;

    const studentPayload = {
      name: latestName,
      nis: latestId,
      className: latestClass,
      email: latestEmail,
    };

    const tasks: Promise<void>[] = [];

    if (latestExam.formActionUrl) {
      tasks.push(
        submitAnswersToGoogleForm(
          latestExam,
          studentPayload,
          latestQuestions,
          latestAnswers,
          forceAutoSubmit
        )
          .then(res => {
            googleFormSubmitted = res.submitted;
            googleFormSubmitMessage = res.message;
          })
          .catch(() => {
            googleFormSubmitted = false;
            googleFormSubmitMessage = 'Gagal terhubung ke server pengiriman Google Form.';
          })
      );
    }

    if (latestExam.googleSheetWebhookUrl?.trim()) {
      tasks.push(
        submitAnswersToGoogleSheetWebhook(
          latestExam,
          studentPayload,
          {
            hasAnswerKeys,
            score,
            correctCount,
            gradedCount,
            answeredCount,
            totalQuestions,
          },
          latestQuestions,
          latestAnswers,
          latestSwitches
        )
          .then(res => {
            googleSheetSubmitted = res.submitted;
            googleSheetSubmitMessage = res.message;
          })
          .catch(() => {
            googleSheetSubmitted = false;
            googleSheetSubmitMessage = 'Gagal terhubung ke Web App Apps Script Google Sheets.';
          })
      );
    }

    if (tasks.length > 0) {
      await Promise.all(tasks);
    } else {
      googleFormSubmitted = false;
      googleFormSubmitMessage =
        'Ujian ini belum ditautkan ke Google Form asli maupun Web App Apps Script Google Sheets (hasil hanya tersimpan lokal di browser). Tarik soal dari Google Form atau isi URL Apps Script di Dashboard Guru.';
    }

    const sub: StudentSubmission = {
      id: 'sub-' + Date.now(),
      examId: latestExam.id,
      studentName: latestName,
      studentId: latestId,
      studentClass: latestClass,
      score,
      maxScore: 100,
      percentage: score,
      hasAnswerKeys,
      correctCount,
      gradedCount,
      answeredCount,
      totalQuestions,
      timeSpentSeconds: timeSpent,
      tabSwitches: latestSwitches,
      submittedAt: new Date().toISOString(),
      answers: latestAnswers,
      googleFormSubmitted,
      googleFormSubmitMessage,
      googleSheetSubmitted,
      googleSheetSubmitMessage,
    };

    clearActiveSession(latestExam.id);
    setSavedSession(null);
    setIsViolationLocked(false);
    setApprovalRequestId(null);
    setIsSubmitting(false);
    setShowSubmitModal(false);
    setSubmissionResult(sub);
    setIsFinished(true);
  };

  const handleRetryExternalSubmit = async () => {
    if (!currentExam || !submissionResult || isRetryingSubmit) return;
    setIsRetryingSubmit(true);
    try {
      const studentPayload = {
        name: submissionResult.studentName,
        nis: submissionResult.studentId,
        className: submissionResult.studentClass,
        email: studentEmail,
      };
      let nextFormOk = submissionResult.googleFormSubmitted;
      let nextFormMsg = submissionResult.googleFormSubmitMessage;
      let nextSheetOk = submissionResult.googleSheetSubmitted;
      let nextSheetMsg = submissionResult.googleSheetSubmitMessage;

      if (currentExam.formActionUrl && !nextFormOk) {
        try {
          const res = await submitAnswersToGoogleForm(
            currentExam,
            studentPayload,
            shuffledQuestions,
            submissionResult.answers,
            true
          );
          nextFormOk = res.submitted;
          nextFormMsg = res.message;
        } catch {
          nextFormOk = false;
          nextFormMsg = 'Gagal terhubung ke server pengiriman Google Form.';
        }
      }

      if (currentExam.googleSheetWebhookUrl?.trim() && !nextSheetOk) {
        try {
          const res = await submitAnswersToGoogleSheetWebhook(
            currentExam,
            studentPayload,
            {
              hasAnswerKeys: submissionResult.hasAnswerKeys,
              score: submissionResult.score,
              correctCount: submissionResult.correctCount,
              gradedCount: submissionResult.gradedCount,
              answeredCount: submissionResult.answeredCount,
              totalQuestions: submissionResult.totalQuestions,
            },
            shuffledQuestions,
            submissionResult.answers,
            submissionResult.tabSwitches
          );
          nextSheetOk = res.submitted;
          nextSheetMsg = res.message;
        } catch {
          nextSheetOk = false;
          nextSheetMsg = 'Gagal terhubung ke Web App Apps Script Google Sheets.';
        }
      }

      setSubmissionResult(prev =>
        prev
          ? {
              ...prev,
              googleFormSubmitted: nextFormOk,
              googleFormSubmitMessage: nextFormMsg,
              googleSheetSubmitted: nextSheetOk,
              googleSheetSubmitMessage: nextSheetMsg,
            }
          : prev
      );
    } finally {
      setIsRetryingSubmit(false);
    }
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (isExited) {
    handleCloseExamToLogin();
    return null;
  }

  if (isFinished && submissionResult) {
    const isPassed = !submissionResult.hasAnswerKeys || submissionResult.score >= currentExam.passingScore;
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl text-center space-y-6">
          <div className={`w-20 h-20 mx-auto rounded-full flex items-center justify-center ${isPassed ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'}`}>
            <Award className="w-10 h-10" />
          </div>

          <div>
            <h2 className="text-2xl font-bold text-white mb-1">Ujian Selesai &amp; Berhasil Disubmit!</h2>
            <p className="text-slate-400 text-sm">Jawaban Anda hanya dapat dikirimkan 1 (satu) kali dan telah terekam di sistem.</p>
            <div className="mt-3 flex flex-col items-center gap-2">
              {submissionResult.googleFormSubmitMessage && (
                <div className={`text-xs px-4 py-2.5 rounded-xl border max-w-xl ${
                  submissionResult.googleFormSubmitted
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-red-500/10 border-red-500/30 text-red-200'
                }`}>
                  <b>Google Form:</b> {submissionResult.googleFormSubmitMessage}
                </div>
              )}
              {submissionResult.googleSheetSubmitMessage && (
                <div className={`text-xs px-4 py-2.5 rounded-xl border max-w-xl ${
                  submissionResult.googleSheetSubmitted
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                }`}>
                  <b>Google Sheets Langsung:</b> {submissionResult.googleSheetSubmitMessage}
                </div>
              )}
              {autoSubmitReason && (
                <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs px-4 py-2.5 rounded-xl max-w-xl">
                  {autoSubmitReason}
                </div>
              )}
            </div>
          </div>

          {/* Highlighted Score & Correct Count Card */}
          <div className={`p-5 rounded-2xl border ${
            submissionResult.hasAnswerKeys
              ? isPassed
                ? 'bg-emerald-500/10 border-emerald-500/30'
                : 'bg-amber-500/10 border-amber-500/30'
              : 'bg-blue-500/10 border-blue-500/30'
          }`}>
            {submissionResult.hasAnswerKeys ? (
              <div className="flex flex-col sm:flex-row items-center justify-around gap-4">
                <div>
                  <span className="text-xs uppercase tracking-wider text-slate-400 block mb-1">Nilai Hasil Ujian</span>
                  <div className={`text-4xl font-extrabold font-mono ${isPassed ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {submissionResult.score}
                    <span className="text-base font-normal text-slate-400"> / 100</span>
                  </div>
                  <span className={`inline-block mt-1 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                    isPassed ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                  }`}>
                    {isPassed ? `Tuntas (KKM ${currentExam.passingScore})` : `Belum Tuntas (KKM ${currentExam.passingScore})`}
                  </span>
                </div>
                <div className="h-12 w-px bg-slate-800 hidden sm:block" />
                <div>
                  <span className="text-xs uppercase tracking-wider text-slate-400 block mb-1">Jumlah Jawaban Benar</span>
                  <div className="text-2xl font-bold text-white">
                    <span className="text-emerald-400">{submissionResult.correctCount}</span> benar dari{' '}
                    <span>{submissionResult.gradedCount}</span> soal
                  </div>
                  <span className="text-xs text-slate-400 block mt-1">
                    Soal terjawab: {submissionResult.answeredCount} dari {submissionResult.totalQuestions} soal
                  </span>
                </div>
              </div>
            ) : (
              <div>
                <span className="text-xs uppercase tracking-wider text-blue-300 block mb-1">Ringkasan Jawaban Terkirim</span>
                <div className="text-2xl font-bold text-white">
                  {submissionResult.answeredCount} terjawab dari {submissionResult.totalQuestions} soal
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  Nilai akhir dinilai otomatis oleh Google Form Quiz / Google Sheets.
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 py-4 border-y border-slate-800 text-left">
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80">
              <span className="text-xs text-slate-400 block mb-1">Nama Siswa</span>
              <span className="font-bold text-white text-sm">{submissionResult.studentName}</span>
            </div>
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80">
              <span className="text-xs text-slate-400 block mb-1">Nomor Ujian</span>
              <span className="font-bold text-white text-sm">{submissionResult.studentId}</span>
            </div>
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80">
              <span className="text-xs text-slate-400 block mb-1">Kelas</span>
              <span className="font-bold text-white text-sm">{submissionResult.studentClass}</span>
            </div>
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80">
              <span className="text-xs text-slate-400 block mb-1">Pelanggaran Tab</span>
              <span className="font-bold text-white text-sm">{submissionResult.tabSwitches} kali</span>
            </div>
          </div>

          <div className="pt-4 flex flex-col sm:flex-row justify-center gap-3">
            {((currentExam.formActionUrl && !submissionResult.googleFormSubmitted) ||
              (currentExam.googleSheetWebhookUrl?.trim() && !submissionResult.googleSheetSubmitted)) && (
              <button
                type="button"
                disabled={isRetryingSubmit}
                onClick={() => void handleRetryExternalSubmit()}
                className="flex items-center justify-center space-x-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white font-bold px-6 py-3 rounded-xl text-sm transition-all shadow-lg shadow-amber-600/25"
              >
                {isRetryingSubmit ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Mengirim Ulang...</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    <span>Kirim Ulang ke Google Form / Sheets</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={handleCloseExamToLogin}
              className="flex items-center justify-center space-x-2 bg-red-600 hover:bg-red-500 text-white font-bold px-8 py-3 rounded-xl text-sm transition-all shadow-lg shadow-red-600/25"
            >
              <LogOut className="w-4 h-4" />
              <span>Tutup Ujian &amp; Kembali ke Login</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isExamStarted) {
    const maxAllowed = Math.min(5, Math.max(1, currentExam.antiCheat.maxTabSwitches || 3));
    const totalQuestions = shuffledQuestions.length;
    const answeredCount = shuffledQuestions.filter(q => isQuestionAnswered(q, answers)).length;
    const activeQuestion = shuffledQuestions[currentQuestionIndex];
    const activeQuestionImageSrc = getDisplayImageUrl(activeQuestion?.imageUrl);
    const isOneByOne = currentExam.antiCheat.oneQuestionPerPage !== false;
    const isFirstQuestion = currentQuestionIndex === 0;
    const isLastQuestion = currentQuestionIndex === totalQuestions - 1;

    const renderQuestionAnswerControl = (q: Question) => {
      const qType = q.type || (q.options.length > 0 ? 'multiple_choice' : 'short_answer');

      if (qType === 'short_answer') {
        const textVal = typeof answers[q.id] === 'string' ? (answers[q.id] as string) : '';
        return (
          <input
            type="text"
            value={textVal}
            onChange={e => setAnswers({ ...answers, [q.id]: e.target.value })}
            placeholder="Ketik jawaban singkat Anda di sini..."
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500 select-text"
          />
        );
      }

      if (qType === 'paragraph') {
        const textVal = typeof answers[q.id] === 'string' ? (answers[q.id] as string) : '';
        return (
          <textarea
            rows={4}
            value={textVal}
            onChange={e => setAnswers({ ...answers, [q.id]: e.target.value })}
            placeholder="Ketik jawaban uraian Anda di sini..."
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500 select-text"
          />
        );
      }

      if (qType === 'checkbox') {
        const selectedList = Array.isArray(answers[q.id]) ? (answers[q.id] as number[]) : [];
        return (
          <div className="grid grid-cols-1 gap-3">
            {q.options.map((opt, optIdx) => {
              const isChecked = selectedList.includes(optIdx);
              return (
                <label
                  key={optIdx}
                  className={`flex items-center space-x-3.5 p-4 rounded-xl border cursor-pointer transition-all ${
                    isChecked
                      ? 'bg-blue-600/20 border-blue-500 text-white font-medium shadow-md shadow-blue-600/10'
                      : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:bg-slate-950 hover:border-slate-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => {
                      const next = isChecked
                        ? selectedList.filter(i => i !== optIdx)
                        : [...selectedList, optIdx];
                      setAnswers({ ...answers, [q.id]: next });
                    }}
                    className="w-4 h-4 text-blue-600 rounded bg-slate-900 border-slate-700"
                  />
                  <span className={`w-7 h-7 rounded-lg text-xs flex items-center justify-center font-bold shrink-0 ${
                    isChecked ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400'
                  }`}>
                    {String.fromCharCode(65 + optIdx)}
                  </span>
                  <span className="text-sm sm:text-base">{opt}</span>
                </label>
              );
            })}
          </div>
        );
      }

      return (
        <div className="grid grid-cols-1 gap-3">
          {q.options.map((opt, optIdx) => {
            const isSelected = answers[q.id] === optIdx;
            return (
              <label
                key={optIdx}
                className={`flex items-center space-x-3.5 p-4 rounded-xl border cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-blue-600/20 border-blue-500 text-white font-medium shadow-md shadow-blue-600/10'
                    : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:bg-slate-950 hover:border-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name={`question-${q.id}`}
                  checked={isSelected}
                  onChange={() => setAnswers({ ...answers, [q.id]: optIdx })}
                  className="w-4 h-4 text-blue-600 bg-slate-900 border-slate-700"
                />
                <span className={`w-7 h-7 rounded-lg text-xs flex items-center justify-center font-bold shrink-0 ${
                  isSelected ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400'
                }`}>
                  {String.fromCharCode(65 + optIdx)}
                </span>
                <span className="text-sm sm:text-base">{opt}</span>
              </label>
            );
          })}
        </div>
      );
    };

    return (
      <div className="min-h-[100dvh] bg-slate-950 text-white flex flex-col select-none">
        {/* Top CBT Bar */}
        <header className="bg-slate-900 border-b border-slate-800 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-50 shadow-lg">
          <div>
            <div className="flex items-center space-x-2">
              <span className="bg-blue-600 text-white text-xs px-2.5 py-0.5 rounded font-bold">
                {currentExam.subject}
              </span>
              <h2 className="font-bold text-sm md:text-base">{currentExam.title}</h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                Siswa: <b className="text-white">{studentName}</b> ({studentId} - {studentClass})
              </span>
              {currentExam.antiCheat.shuffleQuestions && (
                <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                  <Shuffle className="w-3 h-3" />
                  Acak per Siswa {packetCode ? `(Paket #${packetCode})` : ''}
                </span>
              )}
            </p>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            {currentExam.antiCheat.fullscreen && !isFullscreenActive && (
              <button
                type="button"
                onClick={enterFullscreenAndWakeLock}
                className="flex items-center space-x-1.5 bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 px-3 py-1.5 rounded-xl text-xs text-blue-300 font-semibold transition-all"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Layar Penuh</span>
              </button>
            )}
            {currentExam.antiCheat.detectTabSwitch && (
              <div className="flex items-center space-x-1.5 bg-amber-500/10 border border-amber-500/20 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs text-amber-400 font-medium">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Pelanggaran: {tabSwitches}/{maxAllowed}</span>
              </div>
            )}
            <div className={`flex items-center space-x-2 px-3.5 py-1.5 rounded-xl font-mono font-bold text-base sm:text-lg border ${
              remainingSeconds <= 300
                ? 'bg-red-500/10 border-red-500/30 text-red-400 animate-pulse'
                : 'bg-slate-950 border-slate-700 text-amber-400'
            }`}>
              <Clock className="w-4 h-4 sm:w-5 sm:h-5" />
              <span>{formatTime(remainingSeconds)}</span>
            </div>
          </div>
        </header>

        {showWarningBanner && (
          <div className="bg-red-600 text-white px-4 sm:px-6 py-3 text-center text-xs sm:text-sm font-bold flex flex-wrap items-center justify-center gap-2 shadow-lg">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>PERINGATAN: Anda terdeteksi membuka tab atau window lain! Pelanggaran ke-{tabSwitches} dari {maxAllowed} batas maksimal.</span>
            <button onClick={() => setShowWarningBanner(false)} className="underline ml-2 text-xs bg-black/20 px-2.5 py-1 rounded">Tutup</button>
          </div>
        )}

        {/* Exam Body — extra bottom safe-area clearance prevents mobile Back & Home bar from covering Previous/Next buttons */}
        <main className="max-w-4xl mx-auto w-full px-4 pt-5 sm:pt-8 pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] sm:pb-12 flex-1 space-y-6">
          {isOneByOne && activeQuestion ? (
            <>
              {/* Progress & Question Number Navigator */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-blue-400">
                      Soal {currentQuestionIndex + 1} dari {totalQuestions}
                    </span>
                    <span className="text-xs text-slate-400">
                      • Terjawab: <b className="text-emerald-400">{answeredCount}</b> / {totalQuestions}
                    </span>
                  </div>
                  <button
                    onClick={() => setShowSubmitModal(true)}
                    className="text-xs font-semibold bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 px-3 py-1.5 rounded-lg transition-all"
                  >
                    Selesai &amp; Kumpulkan
                  </button>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 transition-all duration-300"
                    style={{ width: `${totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0}%` }}
                  />
                </div>

                {/* Numbered Question Selector Grid */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {shuffledQuestions.map((q, idx) => {
                    const isCurrent = idx === currentQuestionIndex;
                    const isAnswered = isQuestionAnswered(q, answers);
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setCurrentQuestionIndex(idx)}
                        className={`w-9 h-9 rounded-lg text-xs font-bold font-mono transition-all border ${
                          isCurrent
                            ? 'bg-blue-600 border-blue-400 text-white shadow-md shadow-blue-600/30 scale-105'
                            : isAnswered
                            ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-300 hover:bg-emerald-600/30'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-white'
                        }`}
                        title={`Buka Soal Nomor ${idx + 1}${isAnswered ? ' (Sudah dijawab)' : ' (Belum dijawab)'}`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Single Active Question Card */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
                <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                  <div className="flex items-center flex-wrap gap-2">
                    <span className="bg-blue-600 text-white text-xs sm:text-sm px-3 py-1 rounded-lg font-mono font-bold">
                      Soal #{currentQuestionIndex + 1}
                    </span>
                    {activeQuestion.required && (
                      <span className="text-xs text-red-300 font-semibold bg-red-500/15 border border-red-500/30 px-2 py-0.5 rounded-md">
                        Wajib *
                      </span>
                    )}
                    {isQuestionAnswered(activeQuestion, answers) ? (
                      <span className="text-xs text-emerald-400 font-medium bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full">
                        Sudah Dijawab
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400 font-medium bg-slate-800 px-2.5 py-0.5 rounded-full">
                        Belum Dijawab
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-400">Bobot: {activeQuestion.points} poin</span>
                </div>

                {activeQuestionImageSrc && (
                  <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950 p-3 flex justify-center">
                    <img
                      src={activeQuestionImageSrc}
                      alt={`Gambar Soal ${currentQuestionIndex + 1}`}
                      referrerPolicy="no-referrer"
                      className="max-h-80 w-auto object-contain rounded-lg"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <h4 className="font-semibold text-white text-base sm:text-lg leading-relaxed whitespace-pre-line">
                    {activeQuestion.text}
                  </h4>
                  {activeQuestion.description && (
                    <p className="text-xs sm:text-sm text-slate-400 whitespace-pre-line">
                      {activeQuestion.description}
                    </p>
                  )}
                </div>

                {renderQuestionAnswerControl(activeQuestion)}

                {/* Previous / Next / Submit Navigation */}
                <div className="pt-6 border-t border-slate-800 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={isFirstQuestion}
                    onClick={() => setCurrentQuestionIndex(prev => Math.max(0, prev - 1))}
                    className={`flex items-center space-x-2 px-5 py-3 rounded-xl text-sm font-semibold transition-all border ${
                      isFirstQuestion
                        ? 'bg-slate-950/50 border-slate-800 text-slate-600 cursor-not-allowed'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white'
                    }`}
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Sebelumnya</span>
                  </button>

                  {isLastQuestion ? (
                    <button
                      type="button"
                      onClick={() => setShowSubmitModal(true)}
                      className="flex items-center space-x-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6 sm:px-8 py-3 rounded-xl text-sm transition-all shadow-lg shadow-emerald-600/30"
                    >
                      <span>Selesai &amp; Kirim Jawaban (1x)</span>
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCurrentQuestionIndex(prev => Math.min(totalQuestions - 1, prev + 1))}
                      className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-500 text-white font-bold px-6 py-3 rounded-xl text-sm transition-all shadow-lg shadow-blue-600/30"
                    >
                      <span>Berikutnya</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </>
          ) : (
            /* Fallback: All Questions List Mode (when teacher disables one-by-one) */
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">
                  Ujian Sekolah CBT ({currentExam.antiCheat.shuffleQuestions ? 'Acak Soal per Siswa' : 'Urutan Standar'})
                </span>
                <span className="text-xs text-slate-400">Terjawab: {answeredCount} / {totalQuestions} Butir</span>
              </div>

              <div className="space-y-8">
                {shuffledQuestions.map((q, idx) => (
                  <div key={q.id} className="bg-slate-950 border border-slate-800/80 p-6 rounded-xl space-y-4">
                    <h4 className="font-semibold text-white text-sm md:text-base flex items-start gap-3">
                      <span className="bg-blue-600 text-white text-xs px-2.5 py-1 rounded-lg font-mono">
                        Soal #{idx + 1}
                      </span>
                      <span className="flex-1 whitespace-pre-line">{q.text}</span>
                    </h4>

                    {(() => {
                      const listImgSrc = getDisplayImageUrl(q.imageUrl);
                      return listImgSrc ? (
                        <div className="rounded-lg overflow-hidden border border-slate-800 bg-slate-900 p-2 max-w-md">
                          <img
                            src={listImgSrc}
                            alt={`Gambar Soal ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="max-h-64 w-auto object-contain rounded"
                          />
                        </div>
                      ) : null;
                    })()}

                    <div className="pl-2 sm:pl-8">
                      {renderQuestionAnswerControl(q)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-6 border-t border-slate-800 flex justify-between items-center">
                <p className="text-xs text-slate-400">Jawaban hanya dapat disubmit 1 kali. Periksa kembali sebelum mengirim.</p>
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(true)}
                  className="flex items-center space-x-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-8 py-3 rounded-xl text-sm transition-all shadow-lg shadow-emerald-600/30"
                >
                  <span>Selesai &amp; Kirim Jawaban (1x)</span>
                  <CheckCircle2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </main>

        {/* Submit Confirmation Modal */}
        {showSubmitModal && (() => {
          const missingRequiredIndices = shuffledQuestions
            .map((q, idx) => (q.required && !isQuestionAnswered(q, answers) ? idx : -1))
            .filter(idx => idx !== -1);
          const blockedByGoogleFormRequired = Boolean(currentExam.formActionUrl) && missingRequiredIndices.length > 0;
          return (
            <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    blockedByGoogleFormRequired ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/20 text-emerald-400'
                  }`}>
                    {blockedByGoogleFormRequired ? <AlertTriangle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white">Konfirmasi Kirim Jawaban</h3>
                    <p className="text-xs text-slate-400">Jawaban hanya dapat disubmit 1 (satu) kali.</p>
                  </div>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Total Soal</span>
                    <span className="font-bold text-white">{totalQuestions} butir</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Sudah Dijawab</span>
                    <span className="font-bold text-emerald-400">{answeredCount} butir</span>
                  </div>
                  {totalQuestions - answeredCount > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Belum Dijawab</span>
                      <span className="font-bold text-amber-400">{totalQuestions - answeredCount} butir</span>
                    </div>
                  )}
                </div>

                {blockedByGoogleFormRequired ? (
                  <div className="text-xs text-red-200 bg-red-500/10 border border-red-500/30 rounded-xl p-3.5 space-y-2">
                    <p className="font-semibold text-red-300">
                      Masih ada {missingRequiredIndices.length} soal wajib (*) yang belum dijawab:
                    </p>
                    <p className="font-mono text-red-200">
                      Nomor {missingRequiredIndices.slice(0, 10).map(i => `#${i + 1}`).join(', ')}
                      {missingRequiredIndices.length > 10 ? ', ...' : ''}
                    </p>
                    <p className="text-red-200/90">
                      Google Form akan menolak penyimpanan jawaban jika ada soal wajib yang kosong. Silakan lengkapi soal wajib terlebih dahulu.
                    </p>
                  </div>
                ) : totalQuestions - answeredCount > 0 ? (
                  <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
                    Masih ada {totalQuestions - answeredCount} soal yang belum dijawab. Pastikan Anda sudah yakin sebelum mengumpulkan.
                  </p>
                ) : null}

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      if (blockedByGoogleFormRequired && missingRequiredIndices.length > 0) {
                        setCurrentQuestionIndex(missingRequiredIndices[0]);
                      }
                      setShowSubmitModal(false);
                    }}
                    className="px-4 py-2.5 rounded-xl text-sm font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 transition-all"
                  >
                    {blockedByGoogleFormRequired ? `Lompat ke Soal #${missingRequiredIndices[0] + 1}` : 'Kembali Cek Soal'}
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting || blockedByGoogleFormRequired}
                    onClick={() => void calculateScoreAndSubmit(false)}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-lg shadow-emerald-600/30 transition-all"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Mengirim...</span>
                      </>
                    ) : (
                      <span>Ya, Kirim Sekarang</span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Fullscreen Recovery Overlay (triggered after returning from another tab/window or exiting fullscreen) */}
        {needsFullscreenResume && currentExam.antiCheat.fullscreen && !showSubmitModal && !isViolationLocked && (
          <div className="fixed inset-0 z-[60] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-blue-500/40 rounded-2xl max-w-md w-full p-6 shadow-2xl text-center space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center mx-auto">
                <Maximize2 className="w-7 h-7" />
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-bold text-white">Kembali ke Mode Layar Penuh</h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Mode layar penuh terhenti saat Anda keluar dari halaman ujian. Ketuk tombol di bawah agar layar kembali penuh dan tombol <b>Sebelumnya</b> / <b>Berikutnya</b> tidak tertutup tombol Back &amp; Home HP.
                </p>
                {tabSwitches > 0 && (
                  <p className="text-xs font-semibold text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
                    Peringatan pindah tab/window: {tabSwitches} dari {maxAllowed} batas maksimal.
                  </p>
                )}
              </div>
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={enterFullscreenAndWakeLock}
                  className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-bold px-5 py-3 rounded-xl text-sm shadow-lg shadow-blue-600/30 transition-all"
                >
                  <Maximize2 className="w-4 h-4" />
                  <span>Kembali ke Layar Penuh &amp; Lanjutkan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNeedsFullscreenResume(false)}
                  className="w-full text-xs text-slate-400 hover:text-slate-200 py-2 transition-colors"
                >
                  Lanjutkan sementara tanpa layar penuh
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Violation Limit Lock Modal — waits for Teacher Approval or Rejection */}
        {isViolationLocked && (
          <div className="fixed inset-0 z-[70] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4">
            <div className={`bg-slate-900 border rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-2xl text-center space-y-5 ${
              approvalStatus === 'approved' ? 'border-emerald-500/50' : 'border-red-500/50'
            }`}>
              <div className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center border ${
                approvalStatus === 'approved'
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                  : 'bg-red-500/20 border-red-500/40 text-red-400'
              }`}>
                {approvalStatus === 'approved' ? (
                  <CheckCircle2 className="w-8 h-8" />
                ) : (
                  <Lock className="w-8 h-8" />
                )}
              </div>

              {approvalStatus === 'approved' ? (
                <div className="space-y-3">
                  <h3 className="text-xl font-bold text-emerald-400">
                    Guru Menyetujui Anda Melanjutkan Ujian!
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Permintaan izin Anda telah disetujui oleh guru. Seluruh jawaban sebelumnya tetap aman tersimpan. Mohon tidak membuka tab atau aplikasi lain lagi.
                  </p>
                  {approvalTeacherNote && (
                    <div className="text-xs bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 rounded-xl px-4 py-2.5">
                      Catatan Guru: {approvalTeacherNote}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleResumeAfterApproval}
                    className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6 py-3.5 rounded-xl text-sm shadow-lg shadow-emerald-600/30 transition-all mt-2"
                  >
                    <Play className="w-4 h-4" />
                    <span>Lanjutkan Ujian</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <span className="inline-block text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-red-500/20 text-red-300 border border-red-500/30">
                      Pelanggaran Tab: {tabSwitches} / {maxAllowed} (Batas Tercapai)
                    </span>
                    <h3 className="text-xl font-bold text-white">
                      Ujian Dijeda — Menunggu Persetujuan Guru
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      Anda telah mencapai batas maksimal pelanggaran membuka tab/window lain. Ujian <b>belum disubmit</b>, namun sementara dikunci hingga guru memberikan keputusan di <b>Dashboard Guru</b> (Setujui Melanjutkan atau Tolak &amp; Submit).
                    </p>
                  </div>

                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-left text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Siswa</span>
                      <span className="font-semibold text-white">{studentName} (No. Ujian: {studentId})</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Jawaban Tersimpan</span>
                      <span className="font-semibold text-emerald-400">{answeredCount} dari {totalQuestions} soal</span>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-slate-400">Status</span>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-amber-400">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Menunggu keputusan guru...
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-800 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setShowProctorPinForm(prev => !prev)}
                      className="text-xs text-blue-400 hover:text-blue-300 underline"
                    >
                      {showProctorPinForm
                        ? 'Sembunyikan Opsi Kode Pengawas'
                        : 'Pengawas di lokasi? Buka opsi Kode Persetujuan Guru'}
                    </button>

                    {showProctorPinForm && (
                      <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3 text-left">
                        <label className="block text-[11px] font-semibold text-slate-300 uppercase">
                          Kode Persetujuan Pengawas / Guru
                        </label>
                        <input
                          type="password"
                          value={proctorPinInput}
                          onChange={e => setProctorPinInput(e.target.value)}
                          placeholder="Masukkan kode persetujuan guru..."
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                        />
                        {proctorPinError && (
                          <p className="text-xs text-red-400">{proctorPinError}</p>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => handleDirectProctorDecision('approved')}
                            className="flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold py-2.5 px-3 rounded-lg text-xs transition-all"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Setujui Lanjut Ujian</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDirectProctorDecision('rejected')}
                            className="flex items-center justify-center gap-1.5 bg-red-600 hover:bg-red-500 text-white font-semibold py-2.5 px-3 rounded-lg text-xs transition-all"
                          >
                            <XCircle className="w-4 h-4" />
                            <span>Tolak &amp; Submit</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: Select Exam */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <h3 className="font-bold text-white text-base">Pilih Jadwal Ujian</h3>
            <p className="text-xs text-slate-400">Pilih mata pelajaran ulangan yang akan dikerjakan hari ini.</p>
            <div className="space-y-2">
              {exams.map(ex => (
                <div
                  key={ex.id}
                  onClick={() => setSelectedExamId(ex.id)}
                  className={`p-4 rounded-xl cursor-pointer border transition-all ${
                    ex.id === selectedExamId
                      ? 'bg-blue-600/10 border-blue-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                    <span className="bg-blue-500/20 text-blue-300 px-2 py-0.5 rounded">{ex.subject}</span>
                    <span>{ex.durationMinutes} Menit</span>
                  </div>
                  <h4 className="font-semibold text-sm">{ex.title}</h4>
                  <div className="mt-2 text-xs text-amber-400 font-mono">
                    Token: {ex.token}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Student Login / Token Gate */}
        <div className="lg:col-span-2">
          {currentExam ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-xl">
              <div className="border-b border-slate-800 pb-6 mb-6">
                <span className="text-xs font-semibold text-blue-400 uppercase tracking-wider">Portal CBT Siswa</span>
                <h3 className="text-2xl font-bold text-white mt-1">{currentExam.title}</h3>
                <div className="flex items-center gap-4 mt-3 text-xs text-slate-400">
                  <span className="flex items-center gap-1"><Clock className="w-4 h-4 text-amber-400" /> {currentExam.durationMinutes} Menit</span>
                  <span className="flex items-center gap-1"><Key className="w-4 h-4 text-emerald-400" /> Token Wajib</span>
                  <span className="flex items-center gap-1"><Monitor className="w-4 h-4 text-blue-400" /> Acak Soal & Submit 1x</span>
                </div>
              </div>

              <form onSubmit={handleStartExam} className="space-y-6 max-w-lg">
                {savedSession && (
                  <div className="bg-blue-600/15 border border-blue-500/40 rounded-2xl p-5 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
                        <RotateCcw className="w-5 h-5" />
                      </div>
                      <div className="text-xs space-y-1">
                        <p className="font-bold text-white text-sm">Sesi Ujian Sebelumnya Tersimpan</p>
                        <p className="text-slate-300">
                          <b>{savedSession.studentName}</b> (No. Ujian: {savedSession.studentId}) • Terakhir di <b>Soal #{savedSession.currentIndex + 1}</b> • {Object.keys(savedSession.answers).length} jawaban tersimpan.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleResumeSavedSession}
                        className="flex-1 flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2.5 rounded-xl text-xs transition-all shadow-md shadow-emerald-600/20"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Lanjutkan Ujian</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDiscardSavedSession}
                        className="px-4 py-2.5 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all"
                      >
                        Hapus Sesi
                      </button>
                    </div>
                  </div>
                )}

                {loginNotice && (
                  <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs p-4 rounded-xl flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{loginNotice}</span>
                  </div>
                )}

                {loginError && (
                  <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-xs p-4 rounded-xl flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <span>{loginError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase mb-2">
                    Nama Lengkap Siswa
                  </label>
                  <input
                    type="text"
                    required
                    value={studentName}
                    onChange={e => setStudentName(e.target.value)}
                    placeholder="Contoh: Ahmad Rizki"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase mb-2">
                      Nomor Ujian
                    </label>
                    <input
                      type="text"
                      required
                      value={studentId}
                      onChange={e => setStudentId(e.target.value)}
                      placeholder="Contoh: UJ-2026-001"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase mb-2">
                      Kelas
                    </label>
                    {currentExam.identityFields?.classOptions && currentExam.identityFields.classOptions.length > 0 ? (
                      <select
                        required
                        value={studentClass}
                        onChange={e => setStudentClass(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                      >
                        <option value="">-- Pilih Kelas --</option>
                        {currentExam.identityFields.classOptions.map((opt, idx) => (
                          <option key={idx} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        required
                        value={studentClass}
                        onChange={e => setStudentClass(e.target.value)}
                        placeholder="Contoh: XII IPA 1"
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                      />
                    )}
                  </div>
                </div>

                {currentExam.collectsEmail && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase mb-2">
                      Email Siswa (Diwajibkan Google Form)
                    </label>
                    <input
                      type="email"
                      required
                      value={studentEmail}
                      onChange={e => setStudentEmail(e.target.value)}
                      placeholder="Contoh: siswa@sekolah.sch.id"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase mb-2">
                    Token Ujian (Diberikan Pengawas)
                  </label>
                  <input
                    type="text"
                    required
                    value={enteredToken}
                    onChange={e => setEnteredToken(e.target.value.toUpperCase())}
                    placeholder="Masukkan Token (Misal: MAT12OK)"
                    className="w-full bg-slate-950 border-2 border-amber-500/50 rounded-xl px-4 py-3 text-amber-400 font-mono font-bold text-center tracking-widest text-lg focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="bg-slate-950 border border-slate-800 p-4 rounded-xl text-xs text-slate-400 space-y-1">
                  <p className="font-semibold text-slate-300 mb-1">Ketentuan Ujian CBT:</p>
                  <p>1. Soal tampil satu per satu dilengkapi tombol <b>Sebelumnya</b> &amp; <b>Berikutnya</b>.</p>
                  <p>2. Nomor &amp; urutan soal diacak secara unik per siswa (berdasarkan Nomor Ujian).</p>
                  <p>3. Setiap siswa <b>hanya dapat submit jawaban 1 kali</b>, diikuti tombol Keluar Ujian.</p>
                </div>

                <button
                  type="submit"
                  disabled={isLoadingForm}
                  className="w-full flex items-center justify-center space-x-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-bold py-3.5 rounded-xl text-sm transition-all shadow-lg shadow-blue-600/30"
                >
                  {isLoadingForm ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{loadingMessage || 'Mempersiapkan ujian...'}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      <span>Mulai Mengerjakan Ujian</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
