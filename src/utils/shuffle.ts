import { Question } from '../types';

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically shuffles questions uniquely per student (examId + studentId).
 * Different students (NIS) receive different question numbering/orders.
 */
export function shuffleQuestionsForStudent(
  questions: Question[],
  examId: string,
  studentId: string
): Question[] {
  const result = [...questions];
  if (result.length <= 1) return result;

  const seed = hashString(`${examId}::${studentId.trim().toLowerCase()}`);
  const rand = createMulberry32(seed);

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

/**
 * Generates a short human-readable packet code unique to a student's exam seed.
 */
export function getStudentPacketCode(examId: string, studentId: string): string {
  const hash = hashString(`${examId}::${studentId.trim().toLowerCase()}`);
  return hash.toString(36).toUpperCase().slice(0, 4).padStart(4, '0');
}
