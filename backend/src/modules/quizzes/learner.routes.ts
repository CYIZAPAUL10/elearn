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
import { GRACE_MS, extendedDeadline, isLate, isTimedOut, phaseOf } from "./timing";
import { queueCertificateIfComplete } from "../certificates/issue";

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
    return { user, course, quiz, questions };
}
type Loaded = NonNullable<Awaited<ReturnType<typeof loadQuiz>>>;

async function findAttempt(req: FastifyRequest, l: Loaded) {
  const id = parseId((req.params as Params).attemptId);
  if (!id) return null;
  return db.quizAttempt.findFirst({ where: { id, quizId: l.quiz.id, userId: l.user.id } });
}

// An attempt whose time has run out is submitted with the answers saved so far, exactly once.
// Its submission time is the deadline itself, so it is never mistaken for a late submission.
async function settle(a: QuizAttempt, l: Loaded): Promise<QuizAttempt> {
  if (a.status !== "in_progress" || phaseOf(a, new Date()) !== "expired") return a;
  const answers = mergeAnswers(l.questions, a.answers, {});
  const score = scoreQuiz(l.questions, answers, l.quiz.passMark);
  await db.quizAttempt.updateMany({
    where: { id: a.id, status: "in_progress" },
    data: {
      status: "submitted",
      submittedAt: a.deadline!,
      answers: answers as Prisma.InputJsonValue,
      scorePct: score.percent,
      passed: score.passed,
    },
  });
    if (score.passed) void queueCertificateIfComplete(l.user.id, l.course.id);
  return (await db.quizAttempt.findUnique({ where: { id: a.id } })) ?? a;
}

const attemptSummary = (a: QuizAttempt) => ({
  id: a.id,
  number: a.number,
  status: a.status,
  scorePct: a.scorePct,
  passed: a.passed,
  submittedAt: a.submittedAt,
});

// An attempt in progress: the questions without their answers, what has been answered so far,
// and the server's clock, so the page can count down against the server and not its own clock.
function currentView(a: QuizAttempt, l: Loaded) {
  return {
    id: a.id,
    number: a.number,
    startedAt: a.startedAt,
    deadline: a.deadline,
    extended: a.extended,
    timeLimitMinutes: l.quiz.timeLimitMinutes,
    serverNow: new Date().toISOString(),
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
    timedOut: isTimedOut(a),
    late: isLate(a),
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
      inProgressAttemptId: attempts.find((a) => a.status === "in_progress" && phaseOf(a, new Date()) !== "expired")?.id ?? null,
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
      if (open) {
        const current = await settle(open, l);
        if (current.status === "in_progress") return { current: currentView(current, l) };
        // its time had run out and it was submitted: carry on and start a new attempt if one is allowed
      }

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
    const found = await findAttempt(req, l);
    if (!found) return reply.code(404).send(NOT_FOUND);
    const a = await settle(found, l);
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
      const found = await findAttempt(req, l);
      if (!found) return reply.code(404).send(NOT_FOUND);
      const body = saveBody.safeParse(req.body);
      if (!body.success) return reply.code(400).send({ error: "validation_failed" });

      const a = await settle(found, l);
      if (a.status !== "in_progress") {
        return reply.code(409).send(
          found.status === "in_progress"
            ? { error: "time_up", message: "Time is up. The answers you had saved were submitted." }
            : { error: "attempt_closed", message: "This attempt has already been submitted." },
        );
      }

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

  // Doubles the time limit, once per attempt, without anyone's approval.
  app.post(
    `${base}/attempts/:attemptId/extend`,
    { preHandler: requireAuth, config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const l = await loadQuiz(req);
      if (!l) return reply.code(404).send(NOT_FOUND);
      const found = await findAttempt(req, l);
      if (!found) return reply.code(404).send(NOT_FOUND);

      const a = await settle(found, l);
      if (a.status !== "in_progress") {
        return reply.code(409).send({ error: "time_up", message: "Time is up, so more time cannot be added." });
      }
      const limit = l.quiz.timeLimitMinutes;
      if (!a.deadline || !limit) {
        return reply.code(409).send({ error: "no_time_limit", message: "This quiz has no time limit." });
      }
      if (a.extended) return { current: currentView(a, l) };

      // Only while there is still time (or grace), and only once, even if two requests arrive together.
      await db.quizAttempt.updateMany({
        where: {
          id: a.id,
          status: "in_progress",
          extended: false,
          deadline: { gte: new Date(Date.now() - GRACE_MS) },
        },
        data: { extended: true, deadline: extendedDeadline(a.startedAt, limit) },
      });
      const fresh = await db.quizAttempt.findUnique({ where: { id: a.id } });
      if (!fresh || fresh.status !== "in_progress" || !fresh.extended) {
        return reply.code(409).send({ error: "time_up", message: "Time is up, so more time cannot be added." });
      }
      return { current: currentView(fresh, l) };
    },
  );

  // Submits and scores the attempt. Sending the answers here as well lets a plain form work without JavaScript.
  // After the time is up only the answers saved before the deadline count.
  app.post(
    `${base}/attempts/:attemptId/submit`,
    { preHandler: requireAuth, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const l = await loadQuiz(req);
      if (!l) return reply.code(404).send(NOT_FOUND);
      const found = await findAttempt(req, l);
      if (!found) return reply.code(404).send(NOT_FOUND);
      const body = submitBody.safeParse(req.body ?? {});
      if (!body.success) return reply.code(400).send({ error: "validation_failed" });

      let a = await settle(found, l);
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
        const fresh = await db.quizAttempt.findUnique({ where: { id: a.id } });
        if (!fresh || fresh.status !== "submitted") return reply.code(409).send({ error: "submit_failed" });
        a = fresh;
        if (a.passed) void queueCertificateIfComplete(l.user.id, l.course.id);
      }
      return { status: "submitted", result: await resultView(a, l) };
    },
  );
}