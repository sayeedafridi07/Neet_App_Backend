import { z } from "zod";

// userId is never accepted here: it always comes from the authenticated token.
// Unknown query keys (including userId) are stripped by z.object.

const period = z.enum(["7d", "30d", "90d", "all"]).default("all");

const scopeFilters = {
  classId: z.uuid("Invalid class ID").optional(),
  subjectId: z.uuid("Invalid subject ID").optional(),
  chapterId: z.uuid("Invalid chapter ID").optional(),
};

export const analyticsQuerySchema = z.object({
  period,
  ...scopeFilters,
});

export const chapterAnalyticsQuerySchema = z.object({
  period,
  ...scopeFilters,
  classId: z.uuid("Invalid class ID"),
  subjectId: z.uuid("Invalid subject ID"),
});

export const trendsQuerySchema = z
  .object({
    period,
    ...scopeFilters,
    // Defaults per period (day for 7d/30d, week for 90d, month for all)
    groupBy: z.enum(["day", "week", "month"]).optional(),
  })
  .refine((query) => !(query.period === "all" && query.groupBy === "day"), {
    path: ["groupBy"],
    message: "Daily grouping is not available for period=all; use week or month",
  });

export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
export type ChapterAnalyticsQuery = z.infer<typeof chapterAnalyticsQuerySchema>;
export type TrendsQuery = z.infer<typeof trendsQuerySchema>;
