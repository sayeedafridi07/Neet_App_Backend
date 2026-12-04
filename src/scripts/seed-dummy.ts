/**
 * Seeds dummy data for analytics/dev testing. Existing data is never touched:
 * every seeded row is tagged (slugs start with "seed-", phones with "+91900000",
 * Razorpay ids with "seed_") so it can be removed again with --reset.
 *
 *   npx tsx src/scripts/seed-dummy.ts            # seed
 *   npx tsx src/scripts/seed-dummy.ts --reset    # remove seeded rows only
 *
 * Refuses to run against a non-local DATABASE_URL unless SEED_ALLOW_REMOTE=1.
 */
import "dotenv/config";
import prisma from "../config/prisma.js";
import {
  Prisma,
  QuizType,
  QuizAttemptStatus,
  QuizAnswerStatus,
  SubscriptionStatus,
  PaymentStatus,
  PlanValidityType,
  SupportCategory,
  SupportStatus,
} from "../generated/prisma/client.js";

const DAY = 86_400_000;
const USERS = 40;
const HISTORY_DAYS = 120;
const QUESTIONS_PER_CHAPTER_QUIZ = 20;
const QUESTIONS_PER_TEST = 30;
const PHONE_PREFIX = "+91900000";

// ---------- guard ----------
const url = process.env.DATABASE_URL ?? "";
const isLocal = /@(localhost|127\.0\.0\.1|0\.0\.0\.0|host\.docker\.internal|postgres|db)[:/]/.test(url);
if (!isLocal && process.env.SEED_ALLOW_REMOTE !== "1") {
  console.error(
    "DATABASE_URL is not a local database. Point it at a local DB, or set SEED_ALLOW_REMOTE=1 to override.",
  );
  process.exit(1);
}

// ---------- helpers ----------
let seed = 42;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const pick = <T>(a: T[]): T => a[Math.floor(rand() * a.length)]!;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const istDate = (d: Date) => {
  const ist = new Date(d.getTime() + 5.5 * 3600_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
};

const CURRICULUM: Record<string, Record<string, string[]>> = {
  physics: {
    "11": ["Units and Measurements", "Motion in a Straight Line", "Laws of Motion", "Work Energy and Power", "Gravitation"],
    "12": ["Electric Charges and Fields", "Current Electricity", "Ray Optics", "Atoms", "Semiconductor Electronics"],
  },
  chemistry: {
    "11": ["Some Basic Concepts of Chemistry", "Structure of Atom", "Chemical Bonding", "Thermodynamics", "Equilibrium"],
    "12": ["Solutions", "Electrochemistry", "Chemical Kinetics", "Coordination Compounds", "Biomolecules"],
  },
  biology: {
    "11": ["The Living World", "Cell: The Unit of Life", "Plant Kingdom", "Photosynthesis in Higher Plants", "Breathing and Exchange of Gases"],
    "12": ["Sexual Reproduction in Flowering Plants", "Principles of Inheritance", "Molecular Basis of Inheritance", "Human Health and Disease", "Ecosystem"],
  },
};
// Base difficulty per subject so subject analytics differ
const SUBJECT_EASE: Record<string, number> = { physics: -0.1, chemistry: 0, biology: 0.1 };

const FIRST = ["Aarav", "Diya", "Ishaan", "Ananya", "Vihaan", "Saanvi", "Arjun", "Kavya", "Reyansh", "Myra", "Aditya", "Anika", "Kabir", "Riya", "Rohan", "Sneha", "Farhan", "Ayesha", "Karthik", "Meera"];
const LAST = ["Sharma", "Patel", "Reddy", "Khan", "Iyer", "Singh", "Gupta", "Nair", "Das", "Joshi"];
const CITIES = ["Hyderabad", "Bengaluru", "Chennai", "Delhi", "Mumbai", "Kota", "Pune", "Lucknow", "Kolkata", "Jaipur"];

// ---------- reset ----------
async function reset() {
  const users = await prisma.user.findMany({ where: { phone: { startsWith: PHONE_PREFIX } }, select: { id: true } });
  const userIds = users.map((u) => u.id);
  const quizzes = await prisma.quiz.findMany({ where: { title: { startsWith: "[seed]" } }, select: { id: true } });
  const quizIds = quizzes.map((q) => q.id);

  // Users cascade to attempts, activity, subscriptions, payments, tickets
  await prisma.quizAttempt.deleteMany({ where: { quizId: { in: quizIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.subscriptionPlan.deleteMany({ where: { name: { startsWith: "[seed]" } } });
  await prisma.questionOption.deleteMany({ where: { question: { quizId: { in: quizIds } } } });
  await prisma.question.deleteMany({ where: { quizId: { in: quizIds } } });
  await prisma.quiz.deleteMany({ where: { id: { in: quizIds } } });
  const chapterWhere = { slug: { startsWith: "seed-" } };
  await prisma.audioLecture.deleteMany({ where: { chapter: chapterWhere } });
  await prisma.keywordRevision.deleteMany({ where: { chapter: chapterWhere } });
  await prisma.chapter.deleteMany({ where: chapterWhere });
  await prisma.subject.deleteMany({ where: { slug: { startsWith: "seed-" } } });
  await prisma.academicClass.deleteMany({ where: { slug: { startsWith: "seed-" } } });
  console.log(`Removed seeded data (${userIds.length} users, ${quizIds.length} quizzes).`);
}

// ---------- content ----------
async function createQuiz(title: string, type: QuizType, chapterId: string | null, n: number, duration: number) {
  const quiz = await prisma.quiz.create({
    data: { title, type, chapterId, durationMinutes: duration, isActive: true },
  });
  for (let i = 1; i <= n; i++) {
    const correct = int(1, 4);
    const text = `${title.replace("[seed] ", "")} — sample question ${i}?`;
    await prisma.question.create({
      data: {
        quizId: quiz.id,
        question: text,
        questionHash: `seed-${quiz.id}-${i}`,
        explanation: `Option ${correct} is correct because of the core concept tested in question ${i}.`,
        order: i,
        options: {
          create: [1, 2, 3, 4].map((o) => ({ text: `Option ${o}`, order: o, isCorrect: o === correct })),
        },
      },
    });
  }
  return prisma.quiz.findUniqueOrThrow({
    where: { id: quiz.id },
    include: { questions: { include: { options: true }, orderBy: { order: "asc" } } },
  });
}
type FullQuiz = Awaited<ReturnType<typeof createQuiz>>;

async function seedContent() {
  const classes = await Promise.all(
    ["11", "12"].map((c, i) =>
      prisma.academicClass.create({ data: { name: `Class ${c}`, slug: `seed-class-${c}`, order: i + 1, isPremium: c === "12" } }),
    ),
  );
  const subjects = await Promise.all(
    Object.keys(CURRICULUM).map((s, i) =>
      prisma.subject.create({
        data: { name: s[0]!.toUpperCase() + s.slice(1), slug: `seed-${s}`, order: i + 1, questionsPerSet: 10 },
      }),
    ),
  );

  const chapterQuizzes: { quiz: FullQuiz; subject: string }[] = [];
  for (const subject of subjects) {
    const key = subject.slug.replace("seed-", "");
    for (const cls of classes) {
      const names = CURRICULUM[key]![cls.slug.replace("seed-class-", "")]!;
      for (const [idx, name] of names.entries()) {
        const slug = `seed-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
        const chapter = await prisma.chapter.create({
          data: { name, slug, order: idx + 1, classId: cls.id, subjectId: subject.id },
        });
        for (let l = 1; l <= 2; l++) {
          await prisma.audioLecture.create({
            data: { title: `${name} – Lecture ${l}`, slug: `seed-lecture-${l}`, audioKey: `seed/audio/${chapter.id}-${l}.mp3`, duration: int(600, 2400), order: l, chapterId: chapter.id, isActive: true },
          });
        }
        await prisma.keywordRevision.create({
          data: { title: `${name} – Keywords`, slug: "seed-keywords", audioKey: `seed/kw/${chapter.id}.mp3`, duration: int(180, 600), order: 1, chapterId: chapter.id, isActive: true },
        });
        const quiz = await createQuiz(`[seed] ${name}`, QuizType.CHAPTER, chapter.id, QUESTIONS_PER_CHAPTER_QUIZ, 30);
        chapterQuizzes.push({ quiz, subject: key });
      }
      process.stdout.write(".");
    }
  }

  const tests: FullQuiz[] = [];
  for (let t = 1; t <= 4; t++) {
    tests.push(await createQuiz(`[seed] NEET Mock Test ${t}`, QuizType.TEST_SERIES, null, QUESTIONS_PER_TEST, 60));
  }
  console.log(`\nContent: ${chapterQuizzes.length} chapter quizzes, ${tests.length} mock tests`);
  return { chapterQuizzes, tests };
}

// ---------- attempts ----------
async function createAttempt(userId: string, quiz: FullQuiz, skill: number, at: Date, setNumber: number | null) {
  const snapshot = {
    quiz: { id: quiz.id, title: quiz.title, durationMinutes: quiz.durationMinutes ?? 30, correctMarks: quiz.correctMarks, wrongMarks: quiz.wrongMarks, skippedMarks: quiz.skippedMarks, setNumber },
    questions: quiz.questions.map((q) => ({
      id: q.id, question: q.question, explanation: q.explanation, imageKey: null, explanationImageKey: null,
      options: q.options.map((o) => ({ id: o.id, text: o.text, imageKey: null, isCorrect: o.isCorrect, order: o.order })),
    })),
  };

  const duration = quiz.durationMinutes ?? 30;
  const roll = rand();
  const status = roll < 0.8 ? QuizAttemptStatus.SUBMITTED : roll < 0.93 ? QuizAttemptStatus.AUTO_SUBMITTED : QuizAttemptStatus.EXPIRED;
  const timeTaken = status === QuizAttemptStatus.SUBMITTED ? int(Math.floor(duration * 0.3), duration - 1) : duration;
  const submittedAt = status === QuizAttemptStatus.EXPIRED ? null : new Date(at.getTime() + timeTaken * 60_000);

  let correct = 0, wrong = 0, skipped = 0, score = 0;
  const answers = quiz.questions.map((q, i) => {
    const r = rand();
    const skipP = 0.12 - skill * 0.08;
    if (r < skipP) {
      skipped++;
      score += quiz.skippedMarks;
      return { questionId: q.id, questionOrder: i + 1, status: QuizAnswerStatus.NOT_ANSWERED, isCorrect: null, marks: new Prisma.Decimal(quiz.skippedMarks), selectedOptionId: null };
    }
    const isCorrect = rand() < skill;
    const opt = isCorrect ? q.options.find((o) => o.isCorrect)! : pick(q.options.filter((o) => !o.isCorrect));
    const marks = isCorrect ? quiz.correctMarks : quiz.wrongMarks;
    isCorrect ? correct++ : wrong++;
    score += marks;
    return { questionId: q.id, questionOrder: i + 1, status: rand() < 0.08 ? QuizAnswerStatus.MARKED_AND_ANSWERED : QuizAnswerStatus.ANSWERED, isCorrect, marks: new Prisma.Decimal(marks), selectedOptionId: opt.id };
  });

  const attempt = await prisma.quizAttempt.create({
    data: {
      quizId: quiz.id, userId, status, startedAt: at, durationMinutes: duration,
      expiresAt: new Date(at.getTime() + duration * 60_000), submittedAt,
      score: new Prisma.Decimal(score), correctAnswers: correct, wrongAnswers: wrong, skippedAnswers: skipped,
      questionsSnapshot: snapshot, setNumber, createdAt: at, updatedAt: submittedAt ?? at,
    },
  });
  await prisma.quizAttemptAnswer.createMany({ data: answers.map((a) => ({ ...a, attemptId: attempt.id })) });
}

// ---------- main ----------
async function main() {
  if (process.argv.includes("--reset")) return reset();

  if (await prisma.user.count({ where: { phone: { startsWith: PHONE_PREFIX } } })) {
    console.log("Seed data already present. Run with --reset first to re-seed.");
    return;
  }

  const now = Date.now();
  const { chapterQuizzes, tests } = await seedContent();

  // Plans
  const plans = await Promise.all([
    prisma.subscriptionPlan.create({ data: { name: "[seed] Monthly", price: 49900, originalPrice: 99900, validityType: PlanValidityType.DURATION, durationDays: 30, features: ["Audio lectures", "Chapter quizzes"], order: 1, isActive: true } }),
    prisma.subscriptionPlan.create({ data: { name: "[seed] NEET 2027 Full", price: 299900, originalPrice: 499900, validityType: PlanValidityType.FIXED_DATE, expiresAt: new Date("2027-05-31"), features: ["Everything", "Test series"], order: 2, isActive: true } }),
  ]);

  let attemptCount = 0;
  for (let u = 1; u <= USERS; u++) {
    const createdAt = new Date(now - int(5, HISTORY_DAYS) * DAY);
    const tenure = Math.floor((now - createdAt.getTime()) / DAY);
    const churned = rand() < 0.25;
    const lastActive = new Date(now - (churned ? int(15, Math.max(15, tenure)) : int(0, 6)) * DAY);
    const name = `${pick(FIRST)} ${pick(LAST)}`;

    const user = await prisma.user.create({
      data: {
        phone: `${PHONE_PREFIX}${String(u).padStart(4, "0")}`, name, targetYear: pick([2026, 2027, 2027, 2028]),
        city: pick(CITIES), schoolName: `${pick(["DPS", "Narayana", "Sri Chaitanya", "KV", "Allen"])} School`,
        profileComplete: rand() < 0.85, lastActiveAt: lastActive, createdAt,
      },
    });

    // Attempts, with skill that improves over time
    const baseSkill = 0.35 + rand() * 0.4;
    const activeSpan = lastActive.getTime() - createdAt.getTime();
    const n = int(5, 45);
    const activeDays = new Set<number>();
    for (let a = 0; a < n; a++) {
      const progress = rand();
      const at = new Date(createdAt.getTime() + progress * activeSpan + int(8, 22) * 3600_000 - 12 * 3600_000);
      if (at.getTime() > now - 2 * 3600_000) continue;
      const isTest = rand() < 0.15;
      const cq = pick(chapterQuizzes);
      const quiz = isTest ? pick(tests) : cq.quiz;
      const skill = clamp(baseSkill + progress * 0.15 + (isTest ? -0.05 : SUBJECT_EASE[cq.subject]!) + (rand() - 0.5) * 0.15, 0.1, 0.95);
      await createAttempt(user.id, quiz, skill, at, isTest ? null : int(1, 2));
      activeDays.add(istDate(at).getTime());
      attemptCount++;
    }
    // Extra browse-only activity days
    for (let d = 0; d < int(3, 25); d++) {
      activeDays.add(istDate(new Date(createdAt.getTime() + rand() * activeSpan)).getTime());
    }
    activeDays.add(istDate(lastActive).getTime());
    await prisma.userDailyActivity.createMany({
      data: [...activeDays].map((t) => ({ userId: user.id, date: new Date(t), createdAt: new Date(t) })),
      skipDuplicates: true,
    });

    // Subscriptions + payments
    const payRoll = rand();
    if (payRoll < 0.55) {
      const plan = pick(plans);
      const startsAt = new Date(createdAt.getTime() + int(0, Math.min(10, tenure)) * DAY);
      const success = payRoll < 0.4;
      const expiresAt = plan.validityType === PlanValidityType.DURATION ? new Date(startsAt.getTime() + 30 * DAY) : plan.expiresAt!;
      const subStatus = !success ? SubscriptionStatus.PENDING : expiresAt.getTime() < now ? SubscriptionStatus.EXPIRED : SubscriptionStatus.ACTIVE;
      const sub = await prisma.subscription.create({
        data: {
          userId: user.id, planId: plan.id, status: subStatus,
          startsAt: success ? startsAt : null, expiresAt: success ? expiresAt : null,
          planSnapshot: { id: plan.id, name: plan.name, price: plan.price, validityType: plan.validityType, durationDays: plan.durationDays },
          createdAt: startsAt,
        },
      });
      const pStatus = success ? PaymentStatus.SUCCESS : rand() < 0.5 ? PaymentStatus.FAILED : PaymentStatus.CREATED;
      await prisma.payment.create({
        data: {
          userId: user.id, subscriptionId: sub.id, amount: plan.price, status: pStatus,
          providerOrderId: `seed_order_${user.id.slice(0, 8)}_${u}`,
          providerPaymentId: pStatus === PaymentStatus.CREATED ? null : `seed_pay_${user.id.slice(0, 8)}_${u}`,
          failureReason: pStatus === PaymentStatus.FAILED ? "Payment declined by bank" : null,
          paidAt: success ? startsAt : null, createdAt: startsAt,
        },
      });
    }

    // Support tickets
    if (rand() < 0.35) {
      const createdT = new Date(createdAt.getTime() + rand() * activeSpan);
      const status = pick([SupportStatus.OPEN, SupportStatus.IN_PROGRESS, SupportStatus.RESOLVED, SupportStatus.RESOLVED]);
      const category = pick(Object.values(SupportCategory));
      await prisma.supportTicket.create({
        data: {
          userId: user.id, category, status, createdAt: createdT,
          message: pick(["Audio lecture is not loading.", "Payment deducted but plan not active.", "Answer to question 12 seems wrong.", "Unable to update my profile.", "Please add more mock tests!", "App crashes when submitting quiz."]),
          adminReply: status === SupportStatus.RESOLVED ? "Thanks for reaching out, this has been fixed." : null,
          repliedAt: status === SupportStatus.RESOLVED ? new Date(createdT.getTime() + int(1, 48) * 3600_000) : null,
        },
      });
    }
    process.stdout.write(`\rUsers: ${u}/${USERS}, attempts: ${attemptCount}`);
  }
  console.log("\nDone.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
