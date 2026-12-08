import "server-only";
import { cache } from "react";
import { apiFetch } from "./api";
import type { Fetched } from "./learning";

export type AttemptSummary = {
  id: string;
  number: number;
  status: string;
  scorePct: number | null;
  passed: boolean | null;
  submittedAt: string | null;
};

export type QuizInfo = {
  quiz: {
    id: string;
    title: string;
    instructions: string;
    required: boolean;
    passMark: number;
    maxAttempts: number | null;
    timeLimitMinutes: number | null;
    questionCount: number;
    totalPoints: number;
  };
  attempts: AttemptSummary[];
  inProgressAttemptId: string | null;
  attemptsLeft: number | null;
  passed: boolean;
};

export type LearnerQuestion =
  | { id: string; type: "single" | "multiple"; prompt: string; points: number; options: { id: string; text: string }[] }
  | { id: string; type: "truefalse" | "short"; prompt: string; points: number };

export type CurrentAttempt = {
  id: string;
  number: number;
  startedAt: string;
  deadline: string | null;
  extended: boolean;
  timeLimitMinutes: number | null;
  serverNow: string;
  answers: Record<string, string | string[] | boolean>;
  questions: LearnerQuestion[];
};

export type ResultView = {
  attempt: AttemptSummary;
  passMark: number;
  earned: number;
  total: number;
  timedOut: boolean;
  late: boolean;
  attemptsLeft: number | null;
  items: { questionId: string; prompt: string; correct: boolean; explanation: string }[];
};

export type AttemptView =
  | { status: "in_progress"; current: CurrentAttempt }
  | { status: "submitted"; result: ResultView };

async function getJson<T>(path: string): Promise<Fetched<T>> {
  try {
    const res = await apiFetch(path);
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, status: 0 };
  }
}

export const getQuizInfo = cache((courseId: string, moduleId: string) =>
  getJson<QuizInfo>(`/me/courses/${courseId}/modules/${moduleId}/quiz`),
);
export const getAttempt = cache((courseId: string, moduleId: string, attemptId: string) =>
  getJson<AttemptView>(`/me/courses/${courseId}/modules/${moduleId}/quiz/attempts/${attemptId}`),
);