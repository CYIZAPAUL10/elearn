import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { audit } from "../../lib/audit";
import { db } from "../../lib/db";
import { NOT_FOUND, findManageableCourse, findModule } from "../content/access";
import { POSITION_STEP } from "../content/position";
import { staff } from "../content/structure.routes";
import { validateQuestion } from "./grading";
import { draftToConfig, quizBody, rowToDraft, sameQuestions, toQuestion, type Draft } from "./model";
import type { FastifyInstance, FastifyRequest } from "fastify";

type Params = { courseId?: string; moduleId?: string };

function problemsOf(drafts: Draft[]) {
  return drafts
    .map((d, i) => ({ question: i + 1, messages: validateQuestion(toQuestion(d, String(i))) }))
    .filter((p) => p.messages.length > 0);
}

async function load(moduleId: string) {
  return db.quiz.findUnique({
    where: { moduleId },
    include: { questions: { orderBy: { position: "asc" } }, _count: { select: { attempts: true } } },
  });
}
type Loaded = NonNullable<Awaited<ReturnType<typeof load>>>;

// The instructor's view, with the answers. Learners get a different, answer-free view.
function view(q: Loaded) {
  return {
    id: q.id,
    title: q.title,
    instructions: q.instructions,
    required: q.required,
    passMark: q.passMark,
    maxAttempts: q.maxAttempts,
    timeLimitMinutes: q.timeLimitMinutes,
    published: q.publishedAt !== null,
    locked: q._count.attempts > 0,
    questions: q.questions.map((r) => ({ id: r.id, ...rowToDraft(r) })),
  };
}

export async function quizRoutes(app: FastifyInstance) {
    async function target(req: FastifyRequest) {
    const p = req.params as Params;
    const course = await findManageableCourse(req.auth!.user, p.courseId);
    if (!course) return null;
    return findModule(course.id, p.moduleId);
  }

  app.get("/courses/:courseId/modules/:moduleId/quiz", { preHandler: staff }, async (req, reply) => {
    const mod = await target(req);
    if (!mod) return reply.code(404).send(NOT_FOUND);
    const quiz = await load(mod.id);
    return { quiz: quiz ? view(quiz) : null };
  });

  // Saves the whole quiz at once, so a save is all or nothing.
  app.put("/courses/:courseId/modules/:moduleId/quiz", { preHandler: staff }, async (req, reply) => {
    const mod = await target(req);
    if (!mod) return reply.code(404).send(NOT_FOUND);
    const parsed = quizBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "validation_failed", fields: z.flattenError(parsed.error).fieldErrors });
    }
    const { questions, ...settings } = parsed.data;

    const existing = await load(mod.id);
    const attempts = existing?._count.attempts ?? 0;
    if (existing && attempts > 0 && !sameQuestions(questions, existing.questions.map(rowToDraft))) {
      return reply.code(409).send({
        error: "quiz_locked",
        message: "Learners have already started this quiz, so its questions can no longer be changed. You can still change the settings.",
      });
    }

    const problems = problemsOf(questions);
    if (existing?.publishedAt && (questions.length === 0 || problems.length > 0)) {
      return reply.code(422).send({
        error: "question_problems",
        message: "This quiz is published, so every question must be complete. Fix the problems, or unpublish the quiz first.",
        problems,
      });
    }

    await db.$transaction(async (tx) => {
      const quiz = await tx.quiz.upsert({
        where: { moduleId: mod.id },
        create: { moduleId: mod.id, ...settings },
        update: settings,
      });
      if (attempts === 0) {
        await tx.quizQuestion.deleteMany({ where: { quizId: quiz.id } });
        if (questions.length > 0) {
          await tx.quizQuestion.createMany({
            data: questions.map((d, i) => ({
              quizId: quiz.id,
              position: (i + 1) * POSITION_STEP,
              type: d.type,
              prompt: d.prompt,
              points: d.points,
              explanation: d.explanation,
              config: draftToConfig(d) as Prisma.InputJsonValue,
            })),
          });
        }
      }
    });
    const saved = await load(mod.id);
    return { quiz: saved ? view(saved) : null, problems };
  });

  app.post("/courses/:courseId/modules/:moduleId/quiz/publish", { preHandler: staff }, async (req, reply) => {
    const mod = await target(req);
    if (!mod) return reply.code(404).send(NOT_FOUND);
    const quiz = await load(mod.id);
    if (!quiz) return reply.code(404).send(NOT_FOUND);
    const drafts = quiz.questions.map(rowToDraft);
    if (drafts.length === 0) {
      return reply.code(422).send({ error: "quiz_empty", message: "Add at least one question before publishing." });
    }
    const problems = problemsOf(drafts);
    if (problems.length > 0) {
      return reply.code(422).send({
        error: "question_problems",
        message: "Some questions need fixing before this quiz can be published.",
        problems,
      });
    }
    await db.quiz.update({ where: { id: quiz.id }, data: { publishedAt: quiz.publishedAt ?? new Date() } });
    await audit({
      actorId: req.auth!.user.id,
      action: "quiz.published",
      entityType: "quiz",
      entityId: quiz.id,
      metadata: { moduleId: mod.id, questions: drafts.length },
    });
    const saved = await load(mod.id);
    return { quiz: saved ? view(saved) : null };
  });

  app.post("/courses/:courseId/modules/:moduleId/quiz/unpublish", { preHandler: staff }, async (req, reply) => {
    const mod = await target(req);
    if (!mod) return reply.code(404).send(NOT_FOUND);
    const quiz = await load(mod.id);
    if (!quiz) return reply.code(404).send(NOT_FOUND);
    await db.quiz.update({ where: { id: quiz.id }, data: { publishedAt: null } });
    await audit({
      actorId: req.auth!.user.id,
      action: "quiz.unpublished",
      entityType: "quiz",
      entityId: quiz.id,
      metadata: { moduleId: mod.id },
    });
    const saved = await load(mod.id);
    return { quiz: saved ? view(saved) : null };
  });
}