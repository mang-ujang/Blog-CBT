import { AnswerValue, Question } from '../types';

export interface ExamScoreSummary {
  hasAnswerKeys: boolean;
  gradedCount: number;
  correctCount: number;
  earnedPoints: number;
  totalPoints: number;
  score: number; // 0..100
}

export function questionHasAnswerKey(q: Question): boolean {
  if (q.type === 'checkbox') {
    return Array.isArray(q.correctAnswers) && q.correctAnswers.length > 0;
  }
  if (q.type === 'short_answer') {
    return (
      Array.isArray(q.correctAnswerTexts) &&
      q.correctAnswerTexts.some(t => t.trim().length > 0)
    );
  }
  if (q.type === 'paragraph') {
    return false;
  }
  return typeof q.correctAnswer === 'number' && q.correctAnswer >= 0;
}

export function isQuestionAnswerCorrect(q: Question, answer: AnswerValue | undefined): boolean {
  if (answer === undefined || answer === null || answer === '') return false;

  if (q.type === 'checkbox') {
    if (!Array.isArray(q.correctAnswers) || q.correctAnswers.length === 0) return false;
    if (!Array.isArray(answer)) return false;
    const expected = [...new Set(q.correctAnswers)].sort((a, b) => a - b);
    const actual = [...new Set(answer)].sort((a, b) => a - b);
    if (expected.length !== actual.length) return false;
    return expected.every((val, i) => val === actual[i]);
  }

  if (q.type === 'short_answer') {
    if (!Array.isArray(q.correctAnswerTexts) || q.correctAnswerTexts.length === 0) return false;
    if (typeof answer !== 'string') return false;
    const normalized = answer.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!normalized) return false;
    return q.correctAnswerTexts.some(
      t => t.trim().toLowerCase().replace(/\s+/g, ' ') === normalized
    );
  }

  if (typeof q.correctAnswer === 'number' && q.correctAnswer >= 0) {
    return answer === q.correctAnswer;
  }

  return false;
}

export function evaluateExamAnswers(
  questions: Question[],
  answers: Record<string, AnswerValue>
): ExamScoreSummary {
  const gradedQuestions = questions.filter(questionHasAnswerKey);
  if (gradedQuestions.length === 0) {
    return {
      hasAnswerKeys: false,
      gradedCount: 0,
      correctCount: 0,
      earnedPoints: 0,
      totalPoints: 0,
      score: 0,
    };
  }

  let correctCount = 0;
  let earnedPoints = 0;
  let totalPoints = 0;

  for (const q of gradedQuestions) {
    const pts = typeof q.points === 'number' && q.points > 0 ? q.points : 1;
    totalPoints += pts;
    if (isQuestionAnswerCorrect(q, answers[q.id])) {
      correctCount++;
      earnedPoints += pts;
    }
  }

  const score =
    totalPoints > 0
      ? Math.round((earnedPoints / totalPoints) * 100)
      : Math.round((correctCount / gradedQuestions.length) * 100);

  return {
    hasAnswerKeys: true,
    gradedCount: gradedQuestions.length,
    correctCount,
    earnedPoints,
    totalPoints,
    score,
  };
}
