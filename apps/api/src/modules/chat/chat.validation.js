import { z } from "zod";

export const askQuestionSchema = z.object({
  question: z.string().min(1, "Question is required").max(2000),
  sessionId: z.string().uuid().optional(),
});

export const feedbackSchema = z.object({
  helpful: z.boolean(),
  note: z.string().trim().max(500).optional(),
});
