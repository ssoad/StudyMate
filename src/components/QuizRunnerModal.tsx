import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  LayoutGrid,
  List,
  RotateCcw,
  Send,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import { prepService } from '../lib/prepService';
import { RichLessonContent } from './RichLessonContent';
import type { PrepExamAttempt, PrepExamPaperWritten } from '../types/prep';

export interface NormalizedQuizQuestion {
  id: string;
  question: string;
  options: Record<string, string>;
  correctOption?: string | null;
  explanation?: string;
  subject?: string;
}

interface QuizRunnerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  sourceKind: 'past_paper' | 'live_mock' | 'custom_quiz';
  paperKey: string;
  durationMinutes: number;
  negativeMark?: number;
  questions: NormalizedQuizQuestion[];
  writtenQuestions?: PrepExamPaperWritten[];
  onCompleted?: (attempt: PrepExamAttempt | null) => void;
}

function formatClock(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function QuizRunnerModal({
  isOpen,
  onClose,
  title,
  sourceKind,
  paperKey,
  durationMinutes,
  negativeMark = 0.25,
  questions,
  writtenQuestions = [],
  onCompleted,
}: QuizRunnerModalProps) {
  const { user } = useAuthStore();
  const addToast = useToastStore((s) => s.addToast);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [viewMode, setViewMode] = useState<'single' | 'list'>('single');
  const [secondsLeft, setSecondsLeft] = useState(Math.max(60, durationMinutes * 60));
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong' | 'unanswered'>('all');

  // Reset state when opening a new quiz
  useEffect(() => {
    if (!isOpen) return;
    setAnswers({});
    setFlagged(new Set());
    setCurrentIndex(0);
    setSecondsLeft(Math.max(60, (durationMinutes || 20) * 60));
    setElapsedSeconds(0);
    setSubmitted(false);
    setSubmitting(false);
    setReviewFilter('all');
  }, [isOpen, paperKey, durationMinutes, questions.length]);

  // Countdown tick
  useEffect(() => {
    if (!isOpen || submitted || questions.length === 0) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((e) => e + 1);
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, submitted, questions.length]);

  // Auto-submit when timer hits zero
  useEffect(() => {
    if (isOpen && !submitted && secondsLeft === 0 && questions.length > 0 && !submitting) {
      handleSubmit();
    }
  }, [secondsLeft, isOpen, submitted, questions.length]);

  const stats = useMemo(() => {
    let answered = 0;
    let correct = 0;
    let wrong = 0;
    let gradable = 0;

    for (const q of questions) {
      const truth = (q.correctOption || '').trim().toUpperCase();
      if (truth) gradable += 1;
      const picked = (answers[q.id] || '').trim().toUpperCase();
      if (picked) {
        answered += 1;
        if (truth) {
          if (picked === truth) correct += 1;
          else wrong += 1;
        }
      }
    }
    const rawScore = correct - wrong * negativeMark;
    const score = Math.round(rawScore * 100) / 100;
    return { answered, correct, wrong, gradable, score };
  }, [questions, answers, negativeMark]);

  const handleSelectOption = (qId: string, optKey: string) => {
    if (submitted) return;
    setAnswers((prev) => ({
      ...prev,
      [qId]: prev[qId] === optKey ? '' : optKey,
    }));
  };

  const toggleFlag = (qId: string) => {
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(qId)) next.delete(qId);
      else next.add(qId);
      return next;
    });
  };

  const handleSubmit = async () => {
    if (submitted || submitting) return;
    setSubmitting(true);
    setSubmitted(true);
    try {
      let saved: PrepExamAttempt | null = null;
      if (user) {
        const cleanAnswers: Record<string, string> = {};
        for (const [k, v] of Object.entries(answers)) {
          if (v) cleanAnswers[k] = v;
        }
        saved = await prepService.saveExamAttempt({
          user_id: user.id,
          source_kind: sourceKind,
          paper_key: paperKey,
          title,
          total_questions: questions.length,
          answered_count: stats.answered,
          correct_count: stats.correct,
          wrong_count: stats.wrong,
          score: stats.score,
          max_marks: stats.gradable || questions.length,
          duration_seconds: elapsedSeconds,
          answers: cleanAnswers,
        });

        // For custom quizzes sourced directly from prep_mcqs, sync wrong/right attempts for Mistake Queue
        if (sourceKind === 'custom_quiz') {
          await Promise.all(
            questions.slice(0, 60).map((q) => {
              const picked = (answers[q.id] || '').trim().toUpperCase();
              const truth = (q.correctOption || '').trim().toUpperCase();
              if (!picked || !truth) return Promise.resolve(null);
              return prepService.recordMcqAttempt(user.id, q.id, picked, picked === truth);
            })
          );
        }
      }
      addToast(`Exam submitted · Score ${stats.score}/${stats.gradable || questions.length}`, 'success');
      onCompleted?.(saved);
    } catch {
      addToast('Completed locally, but failed to sync attempt history', 'info');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestart = () => {
    setAnswers({});
    setFlagged(new Set());
    setCurrentIndex(0);
    setSecondsLeft(Math.max(60, (durationMinutes || 20) * 60));
    setElapsedSeconds(0);
    setSubmitted(false);
  };

  if (!isOpen) return null;

  const currentQ = questions[currentIndex];
  const reviewQuestions = questions.filter((q) => {
    const picked = (answers[q.id] || '').trim().toUpperCase();
    const truth = (q.correctOption || '').trim().toUpperCase();
    if (reviewFilter === 'wrong') return Boolean(picked && truth && picked !== truth);
    if (reviewFilter === 'unanswered') return !picked;
    return true;
  });

  const renderQuestionCard = (q: NormalizedQuizQuestion, idx: number) => {
    const picked = (answers[q.id] || '').trim().toUpperCase();
    const truth = (q.correctOption || '').trim().toUpperCase();
    const opts = Object.entries(q.options || {});
    const isFlagged = flagged.has(q.id);

    return (
      <div
        key={q.id}
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="badge badge-primary">Q{idx + 1}</span>
            {q.subject && <span className="text-xs text-[var(--text-muted)]">{q.subject}</span>}
          </div>
          {!submitted ? (
            <button
              type="button"
              onClick={() => toggleFlag(q.id)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium border transition-colors ${
                isFlagged
                  ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Flag size={13} /> {isFlagged ? 'Flagged' : 'Flag'}
            </button>
          ) : truth ? (
            picked === truth ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 size={14} /> Correct
              </span>
            ) : picked ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                <XCircle size={14} /> Incorrect (Ans: {truth})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                <AlertCircle size={14} /> Skipped (Ans: {truth})
              </span>
            )
          ) : null}
        </div>

        <div className="text-sm sm:text-base font-medium text-[var(--text)] leading-relaxed break-words">
          {q.question}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {opts.map(([k, val]) => {
            const keyUpper = k.toUpperCase();
            const isPicked = picked === keyUpper;
            const isCorrectOpt = truth !== '' && keyUpper === truth;

            let cls =
              'border-[var(--border)] bg-[var(--surface-hover)]/35 hover:border-[var(--primary)]';
            if (!submitted) {
              if (isPicked) {
                cls = 'border-[var(--primary)] bg-[var(--primary)]/14 text-[var(--text)] ring-1 ring-[var(--primary)]';
              }
            } else {
              if (isCorrectOpt) {
                cls = 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
              } else if (isPicked && truth !== '') {
                cls = 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300';
              } else if (isPicked) {
                cls = 'border-[var(--primary)] bg-[var(--primary)]/12';
              }
            }

            return (
              <button
                key={k}
                type="button"
                disabled={submitted}
                onClick={() => handleSelectOption(q.id, keyUpper)}
                className={`text-left rounded-xl border px-3.5 py-2.5 text-sm flex items-start gap-2.5 transition-all ${cls}`}
              >
                <span className="font-bold shrink-0">{keyUpper}.</span>
                <span className="min-w-0 break-words">{val}</span>
              </button>
            );
          })}
        </div>

        {submitted && q.explanation && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-hover)]/45 p-3.5 text-xs sm:text-sm">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
              Explanation
            </div>
            <RichLessonContent markdown={q.explanation} />
          </div>
        )}
      </div>
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-[120] bg-black/65 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-5xl max-h-[94vh] flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--background)] shadow-2xl overflow-hidden">
        {/* Top Bar */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[var(--text-main)] truncate">{title}</h2>
            <p className="text-xs text-[var(--text-muted)]">
              {questions.length === 0 && writtenQuestions.length > 0 ? (
                <>
                  {writtenQuestions.length} written {writtenQuestions.length === 1 ? 'question' : 'questions'} · Self-practice & reference
                </>
              ) : (
                <>
                  {stats.answered}/{questions.length} answered
                  {negativeMark > 0 ? ` · -${negativeMark} negative marking` : ''}
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {questions.length > 0 && (
              <div
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xs sm:text-sm font-bold ${
                  secondsLeft < 60 && !submitted
                    ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    : 'border-[var(--border)] bg-[var(--surface-hover)]/60 text-[var(--text-main)]'
                }`}
              >
                <Clock size={14} />
                {submitted ? formatClock(elapsedSeconds) : formatClock(secondsLeft)}
              </div>
            )}

            {!submitted && questions.length > 0 && (
              <button
                type="button"
                onClick={() => setViewMode((v) => (v === 'single' ? 'list' : 'single'))}
                className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
                title="Switch single/list view"
              >
                {viewMode === 'single' ? <List size={15} /> : <LayoutGrid size={15} />}
                <span className="hidden sm:inline">{viewMode === 'single' ? 'All Qs' : 'Focus'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-hover)]"
              aria-label="Close quiz runner"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {questions.length === 0 ? (
            writtenQuestions.length > 0 ? (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs sm:text-sm text-[var(--text-muted)]">
                Written Paper Mode — {writtenQuestions.length} written questions are listed below (no MCQ section in this paper).
              </div>
            ) : (
              <div className="py-12 text-center text-sm text-[var(--text-muted)]">
                No MCQ or written items were found in this paper.
              </div>
            )
          ) : submitted ? (
            /* Results & Review */
            <div className="space-y-5">
              <div className="rounded-2xl border border-[var(--primary)]/30 bg-gradient-to-br from-[var(--primary)]/12 to-emerald-500/8 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-[var(--primary)] text-white flex items-center justify-center shrink-0">
                    <Trophy size={24} />
                  </div>
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
                      Result Summary
                    </div>
                    <div className="text-2xl font-bold text-[var(--text)]">
                      {stats.score} / {stats.gradable || questions.length}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {stats.correct} Correct · {stats.wrong} Wrong · {questions.length - stats.answered} Skipped · Time{' '}
                      {formatClock(elapsedSeconds)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
                  >
                    <RotateCcw size={14} /> Retake
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {(['all', 'wrong', 'unanswered'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setReviewFilter(f)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold border capitalize ${
                      reviewFilter === f
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
                    }`}
                  >
                    {f} ({f === 'all' ? questions.length : f === 'wrong' ? stats.wrong : questions.length - stats.answered})
                  </button>
                ))}
              </div>

              <div className="space-y-4">
                {reviewQuestions.map((q) => {
                  const origIdx = questions.findIndex((item) => item.id === q.id);
                  return renderQuestionCard(q, origIdx);
                })}
              </div>
            </div>
          ) : viewMode === 'single' && currentQ ? (
            <div className="space-y-4">
              {renderQuestionCard(currentQ, currentIndex)}

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="btn btn-secondary btn-sm inline-flex items-center gap-1 disabled:opacity-40"
                >
                  <ChevronLeft size={15} /> Prev
                </button>
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  Question {currentIndex + 1} of {questions.length}
                </span>
                <button
                  type="button"
                  disabled={currentIndex >= questions.length - 1}
                  onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                  className="btn btn-secondary btn-sm inline-flex items-center gap-1 disabled:opacity-40"
                >
                  Next <ChevronRight size={15} />
                </button>
              </div>

              {/* Compact Question Palette */}
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                  Question Navigator
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {questions.map((q, idx) => {
                    const isAns = Boolean(answers[q.id]);
                    const isFlg = flagged.has(q.id);
                    const isCur = idx === currentIndex;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setCurrentIndex(idx)}
                        className={`h-8 min-w-8 px-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          isCur
                            ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                            : isFlg
                            ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : isAns
                            ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'border-[var(--border)] bg-[var(--surface-hover)]/40 text-[var(--text-muted)]'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {questions.map((q, idx) => renderQuestionCard(q, idx))}
            </div>
          )}

          {/* Optional Written section included in Past/Live Papers */}
          {writtenQuestions.length > 0 && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
                Written Section ({writtenQuestions.length} Questions)
              </div>
              <div className="space-y-3">
                {writtenQuestions.map((wq, i) => (
                  <div
                    key={wq.id || i}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface-hover)]/35 p-3.5 text-sm space-y-1"
                  >
                    <div className="text-xs text-[var(--text-muted)] font-semibold">
                      Written {i + 1} {wq.subject ? `· ${wq.subject}` : ''}
                    </div>
                    <RichLessonContent markdown={wq.q} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Submit Footer */}
        {!submitted && questions.length > 0 && (
          <div className="px-4 sm:px-6 py-3.5 border-t border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-3">
            <div className="text-xs text-[var(--text-muted)]">
              {questions.length - stats.answered} remaining
            </div>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="btn btn-primary btn-sm inline-flex items-center gap-1.5"
            >
              <Send size={15} /> Submit & Grade
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
