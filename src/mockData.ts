import { Exam } from './types';

export const initialExams: Exam[] = [
  {
    id: 'exam-1',
    title: 'Ulangan Harian Matematika Wajib Kelas XII - Turunan Fungsi Aljabar',
    subject: 'Matematika',
    className: 'XII IPA 1',
    durationMinutes: 60,
    token: 'MAT12OK',
    googleFormUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSf.../viewform?embedded=true',
    googleSheetUrl: 'https://docs.google.com/spreadsheets/d/1.../edit',
    passingScore: 75,
    antiCheat: {
      fullscreen: true,
      blockRightClick: true,
      blockCopyPaste: true,
      detectTabSwitch: true,
      maxTabSwitches: 3,
      requireTeacherApprovalOnLimit: true,
      teacherUnlockCode: 'GURU2026',
      keepAwake: true,
      shuffleQuestions: true,
      oneQuestionPerPage: true,
    },
    createdAt: '2026-03-01T08:00:00Z',
    questions: [
      {
        id: 'q1',
        text: 'Turunan pertama dari fungsi f(x) = 4x³ - 6x² + 8x - 5 adalah ...',
        options: [
          '12x² - 12x + 8',
          '12x² - 12x - 8',
          '4x² - 6x + 8',
          '12x³ - 12x² + 8x'
        ],
        correctAnswer: 0,
        points: 20,
      },
      {
        id: 'q2',
        text: 'Diketahui f(x) = (2x - 1)³. Nilai dari f\'(x) adalah ...',
        options: [
          '3(2x - 1)²',
          '6(2x - 1)²',
          '2(2x - 1)²',
          '12(2x - 1)²'
        ],
        correctAnswer: 1,
        points: 20,
      },
      {
        id: 'q3',
        text: 'Titik stasioner dari kurva y = x³ - 3x² - 9x + 7 dicapai pada nilai x = ...',
        options: [
          'x = -1 dan x = 3',
          'x = 1 dan x = -3',
          'x = 3 dan x = -3',
          'x = 1 dan x = 3'
        ],
        correctAnswer: 0,
        points: 20,
      },
      {
        id: 'q4',
        text: 'Nilai minimum dari fungsi f(x) = x³ - 3x² dalam interval [-1, 3] adalah ...',
        options: ['-4', '-2', '0', '4'],
        correctAnswer: 0,
        points: 20,
      },
      {
        id: 'q5',
        text: 'Sebuah peluru ditembakkan ke atas dengan persamaan h(t) = 120t - 5t² meter. Tinggi maksimum yang dapat dicapai peluru tersebut adalah ...',
        options: ['720 meter', '1440 meter', '360 meter', '180 meter'],
        correctAnswer: 0,
        points: 20,
      }
    ]
  },
  {
    id: 'exam-2',
    title: 'Ujian Akhir Semester (UAS) Biologi Kelas XI - Sistem Imun & Koordinasi',
    subject: 'Biologi',
    className: 'XI IPA 2',
    durationMinutes: 90,
    token: 'BIOXI99',
    googleFormUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSc.../viewform?embedded=true',
    googleSheetUrl: 'https://docs.google.com/spreadsheets/d/2.../edit',
    passingScore: 70,
    antiCheat: {
      fullscreen: true,
      blockRightClick: true,
      blockCopyPaste: true,
      detectTabSwitch: true,
      maxTabSwitches: 3,
      requireTeacherApprovalOnLimit: true,
      teacherUnlockCode: 'GURU2026',
      keepAwake: true,
      shuffleQuestions: true,
      oneQuestionPerPage: true,
    },
    createdAt: '2026-03-02T09:30:00Z',
    questions: [
      {
        id: 'q21',
        text: 'Kekebalan tubuh yang didapatkan seseorang setelah sembuh dari suatu penyakit disebut sebagai ...',
        options: [
          'Kekebalan pasif buatan',
          'Kekebalan aktif alami',
          'Kekebalan aktif buatan',
          'Kekebalan pasif alami'
        ],
        correctAnswer: 1,
        points: 25,
      },
      {
        id: 'q22',
        text: 'Sel darah putih yang berperan utama dalam memproduksi antibodi untuk melawan antigen adalah ...',
        options: ['Sel T pembunuh', 'Makrofag', 'Sel B / Limfosit B', 'Neutrofil'],
        correctAnswer: 2,
        points: 25,
      },
      {
        id: 'q23',
        text: 'Bagian dari neuron yang berfungsi menghantarkan impuls saraf menjauhi badan sel ke neuron lain adalah ...',
        options: ['Dendrit', 'Akson (Neurit)', 'Sel Schwann', 'Sinapsis'],
        correctAnswer: 1,
        points: 25,
      },
      {
        id: 'q24',
        text: 'Hormon yang dihasilkan oleh kelenjar pankreas yang berfungsi menurunkan kadar gula darah adalah ...',
        options: ['Adrenalin', 'Insulin', 'Tiroksin', 'Estrogen'],
        correctAnswer: 1,
        points: 25,
      }
    ]
  }
];
