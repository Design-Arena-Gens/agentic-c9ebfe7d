"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type EquationDifficulty = "Warm-up" | "Brain Boost" | "Mind Bender";

type Equation = {
  prompt: string;
  solution: number;
  difficulty: EquationDifficulty;
  hint: string;
};

type HistoryEntry = {
  prompt: string;
  given: string;
  correct: boolean;
  solution: number;
  delta: number;
};

const ROUND_DURATION = 60;
const BEST_SCORE_KEY = "math-surge-best-score";
const BEST_STREAK_KEY = "math-surge-best-streak";

const difficultyPresets: Array<{
  label: EquationDifficulty;
  operators: Array<"+" | "-" | "×" | "÷">;
  min: number;
  max: number;
}> = [
  {
    label: "Warm-up",
    operators: ["+", "-"],
    min: 1,
    max: 12,
  },
  {
    label: "Brain Boost",
    operators: ["+", "-", "×"],
    min: 3,
    max: 16,
  },
  {
    label: "Mind Bender",
    operators: ["+", "-", "×", "÷"],
    min: 6,
    max: 24,
  },
];

const randomInt = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1)) + min;

const stageFromCorrect = (correct: number) =>
  Math.min(difficultyPresets.length - 1, Math.floor(correct / 4));

const buildEquation = (stage: number): Equation => {
  const preset = difficultyPresets[stage] ?? difficultyPresets[0];
  const operator =
    preset.operators[randomInt(0, preset.operators.length - 1)] ?? "+";
  let a = randomInt(preset.min, preset.max);
  let b = randomInt(preset.min, preset.max);
  let solution = 0;
  let hint = "";

  if (operator === "+") {
    if (a < b) [a, b] = [b, a];
    solution = a + b;
    hint = `Try pairing numbers to reach the next ten: ${a} + ${b}`;
  } else if (operator === "-") {
    if (a < b) [a, b] = [b, a];
    solution = a - b;
    hint = `Count backwards from ${a} by ${b}.`;
  } else if (operator === "×") {
    solution = a * b;
    hint = `Think of ${a} × ${b} as adding ${a} ${b} times.`;
  } else {
    b = randomInt(2, Math.max(3, Math.floor(preset.max / 2)));
    const quotient = randomInt(
      Math.max(2, Math.floor(preset.min / 2)),
      Math.max(5, Math.floor(preset.max / 2)),
    );
    solution = quotient;
    a = b * quotient;
    hint = `${a} ÷ ${b} asks how many groups of ${b} fit into ${a}.`;
  }

  return {
    prompt: `${a} ${operator} ${b}`,
    solution,
    difficulty: preset.label,
    hint,
  };
};

const calculatePoints = (
  stage: number,
  nextStreak: number,
  secondsLeft: number,
) => {
  const base = 10 + stage * 5;
  const streakBonus = nextStreak > 1 ? (nextStreak - 1) * 3 : 0;
  const speedBonus = Math.max(0, Math.floor(secondsLeft / 15));
  return base + streakBonus + speedBonus;
};

const penaltyForStage = (stage: number) => 6 + stage * 4;

export default function Home() {
  const [equation, setEquation] = useState<Equation>(() => buildEquation(0));
  const [timeLeft, setTimeLeft] = useState<number>(ROUND_DURATION);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showSummary, setShowSummary] = useState(true);
  const [answer, setAnswer] = useState("");
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => {
    if (typeof window === "undefined") {
      return 0;
    }
    const stored = Number(window.localStorage.getItem(BEST_SCORE_KEY));
    return Number.isFinite(stored) ? stored : 0;
  });
  const [streak, setStreak] = useState(0);
  const [sessionPeakStreak, setSessionPeakStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(() => {
    if (typeof window === "undefined") {
      return 0;
    }
    const stored = Number(window.localStorage.getItem(BEST_STREAK_KEY));
    return Number.isFinite(stored) ? stored : 0;
  });
  const [correctCount, setCorrectCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [feedback, setFeedback] = useState<{
    type: "correct" | "incorrect";
    message: string;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    window.localStorage.setItem(BEST_SCORE_KEY, String(bestScore));
  }, [bestScore]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    window.localStorage.setItem(BEST_STREAK_KEY, String(bestStreak));
  }, [bestStreak]);

  const finishRound = useCallback(() => {
    setIsPlaying(false);
    setShowSummary(true);
    setStreak(0);
    setBestScore((prev) => (score > prev ? score : prev));
    setBestStreak((prev) =>
      sessionPeakStreak > prev ? sessionPeakStreak : prev,
    );
  }, [score, sessionPeakStreak]);

  useEffect(() => {
    if (!isPlaying) {
      return;
    }
    const tick = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(tick);
          finishRound();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(tick);
  }, [isPlaying, finishRound]);

  useEffect(() => {
    if (isPlaying) {
      inputRef.current?.focus();
    }
  }, [isPlaying, equation]);

  const accuracy = useMemo(() => {
    if (totalCount === 0) {
      return null;
    }
    const value = Math.round((correctCount / totalCount) * 100);
    return Number.isFinite(value) ? value : null;
  }, [correctCount, totalCount]);

  const progress = (timeLeft / ROUND_DURATION) * 100;

  const startGame = () => {
    setIsPlaying(true);
    setShowSummary(false);
    setTimeLeft(ROUND_DURATION);
    setScore(0);
    setStreak(0);
    setSessionPeakStreak(0);
    setCorrectCount(0);
    setTotalCount(0);
    setHistory([]);
    setFeedback(null);
    setAnswer("");
    setEquation(buildEquation(0));
  };

  const handleStop = () => {
    setTimeLeft(0);
    finishRound();
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isPlaying) {
      return;
    }

    const trimmed = answer.trim();
    if (!trimmed) {
      setFeedback({
        type: "incorrect",
        message: "Type an answer before checking.",
      });
      return;
    }

    const numericGuess = Number(trimmed.replace(",", "."));
    if (!Number.isFinite(numericGuess)) {
      setFeedback({
        type: "incorrect",
        message: "Please enter a number.",
      });
      return;
    }

    const isCorrect = numericGuess === equation.solution;
    const nextTotal = totalCount + 1;
    const nextCorrect = isCorrect ? correctCount + 1 : correctCount;
    const stage = stageFromCorrect(nextCorrect);
    const nextEquation = buildEquation(stage);
    const nextStreak = isCorrect ? streak + 1 : 0;
    const reward = isCorrect ? calculatePoints(stage, nextStreak, timeLeft) : 0;
    const penalty = !isCorrect ? Math.min(penaltyForStage(stage), score) : 0;

    if (isCorrect) {
      setScore((prev) => prev + reward);
      setStreak(nextStreak);
      setSessionPeakStreak((prev) => (nextStreak > prev ? nextStreak : prev));
      setFeedback({
        type: "correct",
        message: `Great! +${reward} points.`,
      });
    } else {
      setScore((prev) => Math.max(0, prev - penalty));
      setStreak(0);
      setFeedback({
        type: "incorrect",
        message: `Close! The answer was ${equation.solution}.`,
      });
    }

    setHistory((prev) => {
      const updated: HistoryEntry[] = [
        {
          prompt: equation.prompt,
          given: trimmed,
          correct: isCorrect,
          solution: equation.solution,
          delta: isCorrect ? reward : -penalty,
        },
        ...prev,
      ];
      return updated.slice(0, 5);
    });

    setCorrectCount(nextCorrect);
    setTotalCount(nextTotal);
    setAnswer("");
    setEquation(nextEquation);
  };

  return (
    <div className="min-h-screen px-4 py-6 text-slate-900">
      <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col gap-6">
        <header className="rounded-3xl bg-white/80 p-5 shadow-lg ring-1 ring-white/60 backdrop-blur-sm">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-500">
                Sprint Timer
              </p>
              <p className="text-3xl font-bold text-slate-900">
                {timeLeft.toString().padStart(2, "0")}s
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                Score
              </p>
              <p className="text-3xl font-bold text-slate-900">{score}</p>
            </div>
          </div>
          <div className="mt-4 h-2 w-full rounded-full bg-slate-200/70">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500 transition-all duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 text-center text-xs font-semibold text-slate-600">
            <div className="rounded-2xl bg-slate-100/80 py-2">
              <p className="text-[0.65rem] uppercase tracking-widest text-slate-400">
                Streak
              </p>
              <p className="text-lg font-bold text-slate-900">{streak}</p>
            </div>
            <div className="rounded-2xl bg-slate-100/80 py-2">
              <p className="text-[0.65rem] uppercase tracking-widest text-slate-400">
                Session Best
              </p>
              <p className="text-lg font-bold text-slate-900">
                {sessionPeakStreak}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-100/80 py-2">
              <p className="text-[0.65rem] uppercase tracking-widest text-slate-400">
                Accuracy
              </p>
              <p className="text-lg font-bold text-slate-900">
                {accuracy !== null ? `${accuracy}%` : "—"}
              </p>
            </div>
          </div>
        </header>

        {showSummary ? (
          <section className="rounded-3xl bg-white/85 p-6 shadow-xl ring-1 ring-white/60 backdrop-blur">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-500">
              Math Sprint
            </p>
            <h1 className="mt-2 text-3xl font-semibold leading-tight text-slate-900">
              Sharpen your skills in 60 seconds
            </h1>
            <p className="mt-3 text-sm text-slate-600">
              Race against the clock to solve as many equations as you can. Earn
              streak and speed bonuses to climb the scoreboard.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3 text-sm text-slate-600">
              <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3">
                <p className="text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-slate-400">
                  Best Score
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {bestScore}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3">
                <p className="text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-slate-400">
                  Best Streak
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {bestStreak}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3">
                <p className="text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-slate-400">
                  Correct
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {correctCount}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3">
                <p className="text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-slate-400">
                  Accuracy
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {accuracy !== null ? `${accuracy}%` : "—"}
                </p>
              </div>
            </div>

            <button
              onClick={startGame}
              className="mt-6 w-full rounded-2xl bg-gradient-to-r from-sky-500 via-blue-500 to-indigo-500 py-3 text-lg font-semibold text-white shadow-md transition hover:brightness-105 active:scale-[0.99]"
            >
              Start 60s Round
            </button>
            {history.length > 0 && (
              <button
                onClick={() => {
                  setHistory([]);
                  setCorrectCount(0);
                  setTotalCount(0);
                  setFeedback(null);
                }}
                className="mt-3 w-full rounded-2xl border border-slate-200 bg-white/70 py-3 text-sm font-semibold text-slate-500 transition hover:bg-slate-100"
              >
                Clear History
              </button>
            )}
          </section>
        ) : (
          <section className="flex flex-1 flex-col gap-5">
            <div className="rounded-3xl bg-white/90 p-6 shadow-xl ring-1 ring-white/60 backdrop-blur">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                <span>{equation.difficulty}</span>
                <span>{totalCount + 1} of ∞</span>
              </div>
              <p className="mt-4 text-5xl font-semibold tracking-tight text-slate-900">
                {equation.prompt}
              </p>
              <p className="mt-3 text-sm text-slate-500">{equation.hint}</p>
            </div>

            <form
              onSubmit={handleSubmit}
              className="rounded-3xl bg-white/90 p-6 shadow-xl ring-1 ring-white/60 backdrop-blur"
            >
              <label
                htmlFor="answer"
                className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400"
              >
                Your answer
              </label>
              <div className="mt-3 flex w-full flex-col gap-3">
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 focus-within:border-sky-400 focus-within:bg-white focus-within:shadow-inner">
                  <span className="text-xl font-semibold text-slate-300">
                    =
                  </span>
                  <input
                    ref={inputRef}
                    id="answer"
                    inputMode="numeric"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    value={answer}
                    onChange={(event) => setAnswer(event.target.value)}
                    className="w-full bg-transparent text-2xl font-semibold tracking-tight text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    placeholder="?"
                  />
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="submit"
                    className="flex-1 rounded-2xl bg-gradient-to-r from-sky-500 via-blue-500 to-indigo-500 py-3 text-lg font-semibold text-white shadow-md transition hover:brightness-105 active:scale-[0.99]"
                  >
                    Check Answer
                  </button>
                  <button
                    type="button"
                    onClick={handleStop}
                    className="rounded-2xl border border-slate-200 bg-white/80 py-3 text-sm font-semibold text-slate-500 shadow-sm transition hover:bg-slate-100 active:scale-[0.99]"
                  >
                    End Round
                  </button>
                </div>
              </div>

              {feedback && (
                <p
                  className={`mt-3 text-sm font-semibold ${
                    feedback.type === "correct"
                      ? "text-sky-600"
                      : "text-rose-500"
                  }`}
                >
                  {feedback.message}
                </p>
              )}
            </form>

            <div className="rounded-3xl bg-white/70 p-5 shadow-inner">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                  Recent Equations
                </h2>
                <span className="text-xs font-semibold text-slate-400">
                  last {history.length} / 5
                </span>
              </div>
              <ul className="mt-4 space-y-3 text-sm font-medium text-slate-600">
                {history.length === 0 && (
                  <li className="rounded-2xl bg-white/80 px-4 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-slate-300">
                    Keep answering to fill your highlights.
                  </li>
                )}
                {history.map((item, index) => (
                  <li
                    key={`${item.prompt}-${index}`}
                    className={`flex items-center justify-between rounded-2xl px-4 py-3 shadow-sm ${
                      item.correct
                        ? "bg-sky-50/90 text-sky-600"
                        : "bg-rose-50/90 text-rose-500"
                    }`}
                  >
                    <span className="text-base font-semibold">
                      {item.prompt}{" "}
                      <span className="text-xs text-slate-400">
                        = {item.solution}
                      </span>
                    </span>
                    <span className="text-sm font-bold">
                      {item.delta > 0 ? `+${item.delta}` : item.delta}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
