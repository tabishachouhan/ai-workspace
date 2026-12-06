import { z } from "zod";

export const askQuestionSchema = z.object({
  question: z.string().min(1, "Question is required").max(2000),
  sessionId: z.string().uuid().optional(),
});

export const feedbackSchema = z.object({
  helpful: z.boolean(),
  note: z.string().trim().max(500).optional(),
});

export const renameSessionSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
});
