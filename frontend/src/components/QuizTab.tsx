import React, { useState, useEffect } from 'react';
import { 
  Loader2, 
  CheckCircle2, 
  XCircle, 
  RotateCcw, 
  Award, 
  HelpCircle, 
  Zap, 
  ShieldAlert, 
  Flame, 
  BookOpen, 
  ArrowLeft, 
  Check, 
  X, 
  Lock 
} from 'lucide-react';

export interface QuizQuestion {
  id: number;
  question: string;
  options: string[];
  correct_option_index: number;
  explanation?: string;
}

export interface QuizData {
  title: string;
  questions: QuizQuestion[];
}

interface QuizTabProps {
  documentId: string;
  quizData: QuizData | null;
  isGenerating: boolean;
  onGenerateQuiz: (difficulty: string) => void;
}

export const QuizTab: React.FC<QuizTabProps> = ({
  documentId,
  quizData,
  isGenerating,
  onGenerateQuiz,
}) => {
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState<number>(0);
  const [selectedOptions, setSelectedOptions] = useState<Record<number, number>>({});
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [showReview, setShowReview] = useState<boolean>(false);
  const [difficulty, setDifficulty] = useState<string>('medium');

  useEffect(() => {
    if (!quizData && !isGenerating && documentId) {
      onGenerateQuiz(difficulty);
    }
  }, [documentId, quizData]);

  const handleDifficultyChange = (newDifficulty: string) => {
    setDifficulty(newDifficulty);
    setCurrentQuestionIdx(0);
    setSelectedOptions({});
    setIsSubmitted(false);
    setShowReview(false);
    onGenerateQuiz(newDifficulty);
  };

  const handleOptionSelect = (optionIdx: number) => {
    if (isSubmitted) return;
    setSelectedOptions((prev) => ({
      ...prev,
      [currentQuestionIdx]: optionIdx,
    }));
  };

  const calculateScore = () => {
    if (!quizData) return 0;
    let score = 0;
    quizData.questions.forEach((q, idx) => {
      if (selectedOptions[idx] === q.correct_option_index) {
        score += 1;
      }
    });
    return score;
  };

  const handleReset = () => {
    setSelectedOptions({});
    setIsSubmitted(false);
    setShowReview(false);
    setCurrentQuestionIdx(0);
  };

  if (isGenerating) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-12 space-y-3">
        <Loader2 className="w-6 h-6 text-zinc-400 animate-spin" />
        <p className="text-xs text-zinc-400 font-mono animate-pulse">
          Generating {difficulty.toUpperCase()} quiz from comprehensive document chapters...
        </p>
      </div>
    );
  }

  if (!quizData || !quizData.questions || quizData.questions.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-12 text-center space-y-4">
        <HelpCircle className="w-8 h-8 text-zinc-600" />
        <p className="text-xs text-zinc-400 font-mono">No assessment questions available.</p>
        <button
          onClick={() => onGenerateQuiz(difficulty)}
          className="bg-white text-zinc-950 font-semibold px-4 py-2 rounded-lg text-xs hover:bg-zinc-200 transition shadow-sm"
        >
          Generate Quiz
        </button>
      </div>
    );
  }

  const currentQ = quizData.questions[currentQuestionIdx];
  const totalQ = quizData.questions.length;
  const hasAnsweredCurrent = selectedOptions[currentQuestionIdx] !== undefined;
  
  // Check if test is currently in progress (answered at least 1 question but not submitted)
  const isQuizInProgress = Object.keys(selectedOptions).length > 0 && !isSubmitted;

  // Score calculations for circular gauge
  const score = calculateScore();
  const percentage = Math.round((score / totalQ) * 100);
  const strokeDashoffset = 314.16 - (percentage / 100) * 314.16;

  let gaugeColor = "text-emerald-500";
  let badgeText = "Mastery Achieved";
  let feedbackText = "Outstanding performance! You have a strong grasp of these concepts.";
  if (percentage < 50) {
    gaugeColor = "text-rose-500";
    badgeText = "Needs Review";
    feedbackText = "Consider reviewing the study cards and handbook chapters before retrying.";
  } else if (percentage < 80) {
    gaugeColor = "text-amber-500";
    badgeText = "Proficient";
    feedbackText = "Good effort! You understand the core ideas, but a few advanced details slipped by.";
  }

  return (
    <div className="flex-1 overflow-y-auto p-8 max-w-4xl mx-auto w-full animate-[fadeIn_0.3s_ease-out] flex flex-col justify-between min-h-[600px]">
      <div>
        {/* Header with Protected Difficulty Selector */}
        <div className="border-b border-zinc-800 pb-4 mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-zinc-100 flex items-center gap-2">
              <span>{quizData.title}</span>
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5 font-mono">
              {isSubmitted
                ? showReview
                  ? "Detailed Question Audit & Explanations"
                  : "Assessment Performance Summary"
                : `Question ${currentQuestionIdx + 1} of ${totalQ}`}
            </p>
          </div>

          {/* Difficulty Selector Pills (Locked during active test) */}
          <div 
            title={isQuizInProgress ? "Submit or reset current quiz to change difficulty" : undefined}
            className={`flex items-center space-x-1 bg-zinc-950 border border-zinc-800 p-1 rounded-lg text-xs font-mono transition-opacity ${
              isQuizInProgress ? 'opacity-50 cursor-not-allowed' : ''
            }`}
          >
            {isQuizInProgress && (
              <div className="px-1.5 text-zinc-500 flex items-center">
                <Lock className="w-3 h-3" />
              </div>
            )}

            <button
              onClick={() => !isQuizInProgress && handleDifficultyChange('easy')}
              disabled={isGenerating || isQuizInProgress}
              className={`px-3 py-1 rounded transition flex items-center space-x-1 ${
                difficulty === 'easy'
                  ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800 font-semibold'
                  : 'text-zinc-500 hover:text-zinc-300 disabled:hover:text-zinc-500'
              }`}
            >
              <Zap className="w-3 h-3" />
              <span>EASY</span>
            </button>

            <button
              onClick={() => !isQuizInProgress && handleDifficultyChange('medium')}
              disabled={isGenerating || isQuizInProgress}
              className={`px-3 py-1 rounded transition flex items-center space-x-1 ${
                difficulty === 'medium'
                  ? 'bg-amber-950/80 text-amber-400 border border-amber-800 font-semibold'
                  : 'text-zinc-500 hover:text-zinc-300 disabled:hover:text-zinc-500'
              }`}
            >
              <ShieldAlert className="w-3 h-3" />
              <span>MEDIUM</span>
            </button>

            <button
              onClick={() => !isQuizInProgress && handleDifficultyChange('hard')}
              disabled={isGenerating || isQuizInProgress}
              className={`px-3 py-1 rounded transition flex items-center space-x-1 ${
                difficulty === 'hard'
                  ? 'bg-rose-950/80 text-rose-400 border border-rose-800 font-semibold'
                  : 'text-zinc-500 hover:text-zinc-300 disabled:hover:text-zinc-500'
              }`}
            >
              <Flame className="w-3 h-3" />
              <span>HARD</span>
            </button>
          </div>
        </div>

        {/* VIEW 1: CIRCULAR SCORECARD SUMMARY */}
        {isSubmitted && !showReview ? (
          <div className="bg-zinc-950 border border-zinc-800 p-8 rounded-2xl text-center space-y-8 animate-[fadeIn_0.3s_ease-out] my-auto max-w-2xl mx-auto shadow-xl">
            <div className="space-y-2">
              <span className="text-[10px] font-mono bg-zinc-900 border border-zinc-800 text-zinc-400 px-3 py-1 rounded-full uppercase tracking-widest">
                {badgeText}
              </span>
              <h3 className="text-xl font-bold text-zinc-100 pt-1">Assessment Completed</h3>
              <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                {feedbackText}
              </p>
            </div>

            {/* Circular Percentage Gauge */}
            <div className="relative w-44 h-44 mx-auto flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 120 120">
                {/* Background Track */}
                <circle
                  cx="60"
                  cy="60"
                  r="50"
                  className="text-zinc-900"
                  strokeWidth="10"
                  stroke="currentColor"
                  fill="transparent"
                />
                {/* Value Progress Circle */}
                <circle
                  cx="60"
                  cy="60"
                  r="50"
                  className={`${gaugeColor} transition-all duration-1000 ease-out`}
                  strokeWidth="10"
                  strokeDasharray="314.16"
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  stroke="currentColor"
                  fill="transparent"
                />
              </svg>

              {/* Center Score Text */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-3xl font-extrabold text-white font-mono tracking-tight">
                  {percentage}%
                </span>
                <span className="text-[11px] text-zinc-500 font-mono mt-0.5">
                  {score} / {totalQ} Correct
                </span>
              </div>
            </div>

            {/* Scorecard Action Buttons */}
            <div className="pt-4 border-t border-zinc-900 flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => setShowReview(true)}
                className="bg-white hover:bg-zinc-200 text-zinc-950 font-semibold px-5 py-2.5 rounded-xl text-xs transition flex items-center space-x-2 shadow-sm active:scale-95"
              >
                <BookOpen className="w-4 h-4" />
                <span>Review Explanations</span>
              </button>

              <button
                onClick={handleReset}
                className="bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white font-medium px-4 py-2.5 rounded-xl text-xs transition flex items-center space-x-2 active:scale-95"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry Quiz</span>
              </button>

              <button
                onClick={() => handleDifficultyChange(difficulty === 'easy' ? 'medium' : difficulty === 'medium' ? 'hard' : 'easy')}
                className="bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white font-medium px-4 py-2.5 rounded-xl text-xs transition active:scale-95"
              >
                Try Next Difficulty
              </button>
            </div>
          </div>
        ) : isSubmitted && showReview ? (
          /* VIEW 2: DETAILED QUESTION AUDIT & EXPLANATIONS */
          <div className="space-y-6 animate-[fadeIn_0.3s_ease-out]">
            <div className="flex items-center justify-between bg-zinc-950 border border-zinc-800 p-4 rounded-xl">
              <button
                onClick={() => setShowReview(false)}
                className="text-xs text-zinc-400 hover:text-white flex items-center space-x-2 transition font-medium"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Scorecard</span>
              </button>
              <div className="text-xs font-mono text-zinc-400">
                Score: <span className="text-white font-bold">{score}</span> / {totalQ} ({percentage}%)
              </div>
            </div>

            {/* List of All Questions */}
            <div className="space-y-6">
              {quizData.questions.map((q, qIdx) => {
                const userChoice = selectedOptions[qIdx];
                const isCorrect = userChoice === q.correct_option_index;

                return (
                  <div key={q.id} className="bg-zinc-950 border border-zinc-800/80 rounded-2xl p-6 space-y-5 shadow-md">
                    <div className="flex items-start justify-between gap-4 border-b border-zinc-900 pb-4">
                      <div className="space-y-1">
                        <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">
                          Question {qIdx + 1}
                        </span>
                        <h4 className="text-sm font-semibold text-zinc-100 leading-relaxed">
                          {q.question}
                        </h4>
                      </div>
                      <div className="shrink-0 mt-1">
                        {isCorrect ? (
                          <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-mono font-medium bg-emerald-950/80 text-emerald-400 border border-emerald-800">
                            <Check className="w-3 h-3" />
                            <span>Correct</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-mono font-medium bg-rose-950/80 text-rose-400 border border-rose-800">
                            <X className="w-3 h-3" />
                            <span>Incorrect</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Options Breakdown */}
                    <div className="grid gap-2.5">
                      {q.options.map((opt, optIdx) => {
                        const isThisCorrect = optIdx === q.correct_option_index;
                        const isThisUserChoice = optIdx === userChoice;

                        let optStyle = "bg-zinc-900/40 border-zinc-800/80 text-zinc-400";
                        let badge = null;

                        if (isThisCorrect) {
                          optStyle = "bg-emerald-950/30 border-emerald-800/80 text-emerald-300 font-medium";
                          badge = <span className="text-[10px] font-mono bg-emerald-900/60 text-emerald-300 px-2 py-0.5 rounded ml-auto">Correct Answer</span>;
                        } else if (isThisUserChoice && !isThisCorrect) {
                          optStyle = "bg-rose-950/30 border-rose-800/80 text-rose-300 line-through opacity-80";
                          badge = <span className="text-[10px] font-mono bg-rose-900/60 text-rose-300 px-2 py-0.5 rounded ml-auto">Your Selection</span>;
                        }

                        return (
                          <div key={optIdx} className={`p-3.5 rounded-xl border text-xs flex items-center space-x-3 ${optStyle}`}>
                            <span className="w-5 h-5 rounded bg-zinc-900 border border-zinc-800 flex items-center justify-center font-mono text-[10px] shrink-0">
                              {String.fromCharCode(65 + optIdx)}
                            </span>
                            <span className="flex-1 leading-relaxed">{opt}</span>
                            {badge}
                          </div>
                        );
                      })}
                    </div>

                    {/* AI Explanation Box */}
                    {q.explanation && (
                      <div className="bg-zinc-900/60 border border-zinc-800/80 p-4 rounded-xl space-y-1 text-xs text-zinc-300 leading-relaxed font-sans">
                        <span className="font-semibold text-zinc-400 font-mono text-[10px] uppercase tracking-wider flex items-center gap-1.5 mb-1">
                          <HelpCircle className="w-3.5 h-3.5 text-zinc-500" />
                          <span>Why this is correct:</span>
                        </span>
                        <p>{q.explanation}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="pt-4 flex justify-center">
              <button
                onClick={() => setShowReview(false)}
                className="bg-white hover:bg-zinc-200 text-zinc-950 font-semibold px-6 py-2.5 rounded-xl text-xs transition shadow-sm"
              >
                Return to Scorecard
              </button>
            </div>
          </div>
        ) : (
          /* VIEW 3: ACTIVE EXAM QUESTION */
          <div className="space-y-6">
            {/* Progress Bar */}
            <div className="w-full bg-zinc-900 h-1.5 rounded-full overflow-hidden mb-8 border border-zinc-800">
              <div
                className="bg-white h-full transition-all duration-300 ease-out"
                style={{ width: `${((currentQuestionIdx + 1) / totalQ) * 100}%` }}
              />
            </div>

            <h3 className="text-sm font-semibold text-zinc-100 leading-relaxed">
              {currentQ.question}
            </h3>

            {/* Exam Options (No explanations or immediate answers revealed!) */}
            <div className="space-y-2.5">
              {currentQ.options.map((option, idx) => {
                const isSelected = selectedOptions[currentQuestionIdx] === idx;
                
                let optionStyle = "bg-zinc-950 border-zinc-800 hover:border-zinc-700 text-zinc-300";
                if (isSelected) {
                  optionStyle = "bg-zinc-800 border-zinc-500 text-white font-medium shadow-sm";
                }

                return (
                  <div
                    key={idx}
                    onClick={() => handleOptionSelect(idx)}
                    className={`w-full border p-4 rounded-xl text-xs cursor-pointer transition-all flex items-center justify-between group ${optionStyle}`}
                  >
                    <div className="flex items-center space-x-3">
                      <span className="w-6 h-6 rounded-md bg-zinc-900 border border-zinc-800 flex items-center justify-center font-mono text-[10px] text-zinc-400 group-hover:text-white transition">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span>{option}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Navigation Footer (Hidden during Scorecard and Review modes) */}
      {!isSubmitted && (
        <div className="pt-8 mt-6 border-t border-zinc-800 flex items-center justify-between shrink-0">
          <button
            onClick={() => setCurrentQuestionIdx((prev) => Math.max(0, prev - 1))}
            disabled={currentQuestionIdx === 0}
            className="px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white disabled:opacity-40 disabled:pointer-events-none transition"
          >
            Previous
          </button>

          {currentQuestionIdx === totalQ - 1 ? (
            <button
              onClick={() => setIsSubmitted(true)}
              disabled={!hasAnsweredCurrent}
              className="px-5 py-2 rounded-lg text-xs font-semibold bg-white hover:bg-zinc-200 text-zinc-950 disabled:opacity-40 disabled:pointer-events-none transition shadow-sm active:scale-95"
            >
              Submit Assessment
            </button>
          ) : (
            <button
              onClick={() => setCurrentQuestionIdx((prev) => Math.min(totalQ - 1, prev + 1))}
              disabled={!hasAnsweredCurrent}
              className="px-5 py-2 rounded-lg text-xs font-semibold bg-white hover:bg-zinc-200 text-zinc-950 disabled:opacity-40 disabled:pointer-events-none transition shadow-sm active:scale-95"
            >
              Next Question
            </button>
          )}
        </div>
      )}
    </div>
  );
};