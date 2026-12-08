import { Prisma, type QuizAttempt } from "@prisma/client";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { db } from "../../lib/db";
import { requireAuth } from "../auth/auth.plugin";
import { NOT_FOUND, parseId } from "../content/access";
import { findEnrolledCourse } from "../learning/learning.routes";
import { mergeAnswers, parseAnswer } from "./answers";
import { scoreQuiz, toLearnerQuestion, type Question } from "./grading";
import { rowToDraft, toQuestion } from "./model";

type Params = { courseId?: string; moduleId?: string; attemptId?: string };

// Only an enrolled learner, in a published course, for a published quiz with questions.
async function loadQuiz(req: FastifyRequest) {
  const p = req.params as Params;
  const user = req.auth!.user;
  const course = await findEnrolledCourse(user.id, p.courseId);
  const moduleId = parseId(p.moduleId);
  if (!course || !moduleId) return null;
  const quiz = await db.quiz.findFirst({
    where: {
      moduleId,
      deletedAt: null,
      publishedAt: { not: null },
      module: { courseId: course.id, deletedAt: null },
    },
    include: { questions: { orderBy: { position: "asc" } } },
  });
  if (!quiz || quiz.questions.length === 0) return null;
  const questions: Question[] = quiz.questions.map((r) => toQuestion(rowToDraft(r), r.id));
  return { user, quiz, questions };
}
type Loaded = NonNullable<Awaited<ReturnType<typeof loadQuiz>>>;

async function findAttempt(req: FastifyRequest, l: Loaded) {
  const id = parseId((req.params as Params).attemptId);
  if (!id) return null;
  return db.quizAttempt.findFirst({ where: { id, quizId: l.quiz.id, userId: l.user.id } });
}

const attemptSummary = (a: QuizAttempt) => ({
  id: a.id,
  number: a.number,
  status: a.status,
  scorePct: a.scorePct,
  passed: a.passed,
  submittedAt: a.submittedAt,
});

// An attempt in progress: the questions without their answers, and what has been answered so far.
function currentView(a: QuizAttempt, l: Loaded) {
  return {
    id: a.id,
    number: a.number,
    startedAt: a.startedAt,
    deadline: a.deadline,
    answers: mergeAnswers(l.questions, a.answers, {}),
    questions: l.questions.map(toLearnerQuestion),
  };
}

async function attemptsLeft(l: Loaded): Promise<number | null> {
  if (l.quiz.maxAttempts === null) return null;
  const used = await db.quizAttempt.count({ where: { quizId: l.quiz.id, userId: l.user.id } });
  return Math.max(0, l.quiz.maxAttempts - used);
}

// A finished attempt: right or wrong for each question, and the instructor's explanation.
// The correct answers themselves are not sent.
async function resultView(a: QuizAttempt, l: Loaded) {
  const score = scoreQuiz(l.questions, mergeAnswers(l.questions, a.answers, {}), l.quiz.passMark);
  return {
    attempt: attemptSummary(a),
    passMark: l.quiz.passMark,
    earned: score.earned,
    total: score.total,
    attemptsLeft: await attemptsLeft(l),
    items: l.quiz.questions.map((r, i) => ({
      questionId: r.id,
      prompt: r.prompt,
      correct: score.results[i]!.correct,
      explanation: r.explanation,
    })),
  };
}

const saveBody = z.object({ questionId: z.uuid(), answer: z.unknown() });
const submitBody = z.object({ answers: z.record(z.string(), z.unknown()).optional() });

export async function learnerQuizRoutes(app: FastifyInstance) {
  const base = "/me/courses/:courseId/modules/:moduleId/quiz";

  app.get(base, { preHandler: requireAuth }, async (req, reply) => {
    const l = await loadQuiz(req);
    if (!l) return reply.code(404).send(NOT_FOUND);
    const attempts = await db.quizAttempt.findMany({
      where: { quizId: l.quiz.id, userId: l.user.id },
      orderBy: { number: "desc" },
      take: 50,
    });
    const q = l.quiz;
    return {
      quiz: {
        id: q.id,
        title: q.title,
        instructions: q.instructions,
        required: q.required,
        passMark: q.passMark,
        maxAttempts: q.maxAttempts,
        timeLimitMinutes: q.timeLimitMinutes,
        questionCount: l.questions.length,
        totalPoints: l.questions.reduce((n, x) => n + x.points, 0),
      },
      attempts: attempts.filter((a) => a.status === "submitted").map(attemptSummary),
      inProgressAttemptId: attempts.find((a) => a.status === "in_progress")?.id ?? null,
      attemptsLeft: await attemptsLeft(l),
      passed: attempts.some((a) => a.passed === true),
    };
  });

  // Start an attempt, or resume the one in progress.
  app.post(
    `${base}/attempts`,
    { preHandler: requireAuth, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const l = await loadQuiz(req);
      if (!l) return reply.code(404).send(NOT_FOUND);
      const where = { quizId: l.quiz.id, userId: l.user.id };

      const open = await db.quizAttempt.findFirst({ where: { ...where, status: "in_progress" } });
      if (open) return { current: currentView(open, l) };

      const used = await db.quizAttempt.count({ where });
      if (l.quiz.maxAttempts !== null && used >= l.quiz.maxAttempts) {
        return reply.code(409).send({
          error: "no_attempts_left",
          message: "You have used all the attempts allowed for this quiz.",
        });
      }
      const last = await db.quizAttempt.findFirst({ where, orderBy: { number: "desc" }, select: { number: true } });
      const now = new Date();
      try {
        const created = await db.quizAttempt.create({
          data: {
            ...where,
            number: (last?.number ?? 0) + 1,
            startedAt: now,
            deadline: l.quiz.timeLimitMinutes ? new Date(now.getTime() + l.quiz.timeLimitMinutes * 60_000) : null,
          },
        });
        return reply.code(201).send({ current: currentView(created, l) });
      } catch (e) {
        // Two starts at the same moment: the second one gets the attempt the first created.
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
          const again = await db.quizAttempt.findFirst({ where: { ...where, status: "in_progress" } });
          if (again) return { current: currentView(again, l) };
        }
        throw e;
      }
    },
  );

  app.get(`${base}/attempts/:attemptId`, { preHandler: requireAuth }, async (req, reply) => {
    const l = await loadQuiz(req);
    if (!l) return reply.code(404).send(NOT_FOUND);
    const a = await findAttempt(req, l);
    if (!a) return reply.code(404).send(NOT_FOUND);
    if (a.status === "in_progress") return { status: "in_progress", current: currentView(a, l) };
    return { status: "submitted", result: await resultView(a, l) };
  });

  // Saves one answer as it is entered.
  app.put(
    `${base}/attempts/:attemptId/answers`,
    { preHandler: requireAuth, config: { rateLimit: { max: 240, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const l = await loadQuiz(req);
      if (!l) return reply.code(404).send(NOT_FOUND);
      const a = await findAttempt(req, l);
      if (!a) return reply.code(404).send(NOT_FOUND);
      const body = saveBody.safeParse(req.body);
      if (!body.success) return reply.code(400).send({ error: "validation_failed" });

      const question = l.questions.find((q) => q.id === body.data.questionId);
      if (!question) return reply.code(400).send({ error: "unknown_question" });
      const parsed = parseAnswer(question, body.data.answer);
      if (!parsed.ok) {
        return reply.code(400).send({ error: "invalid_answer", message: "That answer is not valid for this question." });
      }

      // One atomic update, so answers saved at the same moment cannot overwrite each other,
      // and nothing is saved once the attempt has been submitted.
      const qid = question.id;
      const changed =
        parsed.value === null
          ? await db.$executeRaw`UPDATE quiz_attempt SET answers = answers - ${qid}::text WHERE id = ${a.id}::uuid AND status = 'in_progress'`
          : await db.$executeRaw`UPDATE quiz_attempt SET answers = jsonb_set(answers, ARRAY[${qid}::text], ${JSON.stringify(parsed.value)}::jsonb, true) WHERE id = ${a.id}::uuid AND status = 'in_progress'`;
      if (changed === 0) {
        return reply.code(409).send({ error: "attempt_closed", message: "This attempt has already been submitted." });
      }
      return { saved: true };
    },
  );

  // Submits and scores the attempt. Sending the answers here as well lets a plain form work without JavaScript.
  app.post(
    `${base}/attempts/:attemptId/submit`,
    { preHandler: requireAuth, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const l = await loadQuiz(req);
      if (!l) return reply.code(404).send(NOT_FOUND);
      let a = await findAttempt(req, l);
      if (!a) return reply.code(404).send(NOT_FOUND);
      const body = submitBody.safeParse(req.body ?? {});
      if (!body.success) return reply.code(400).send({ error: "validation_failed" });

      if (a.status === "in_progress") {
        const answers = mergeAnswers(l.questions, a.answers, body.data.answers);
        const score = scoreQuiz(l.questions, answers, l.quiz.passMark);
        // Only the request that finds the attempt still open scores it.
        await db.quizAttempt.updateMany({
          where: { id: a.id, status: "in_progress" },
          data: {
            status: "submitted",
            submittedAt: new Date(),
            answers: answers as Prisma.InputJsonValue,
            scorePct: score.percent,
            passed: score.passed,
          },
        });
        a = await db.quizAttempt.findUnique({ where: { id: a.id } });
        if (!a || a.status !== "submitted") return reply.code(409).send({ error: "submit_failed" });
      }
      return { status: "submitted", result: await resultView(a, l) };
    },
  );
}