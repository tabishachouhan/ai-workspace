import { askQuestionSchema, feedbackSchema } from "./chat.validation.js";
import { askQuestion, getChatHistory, submitMessageFeedback } from "./chat.service.js";

export async function ask(req, res, next) {
  try {
    const parsed = askQuestionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Validation failed",
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const result = await askQuestion(req.user.id, req.params.projectId, parsed.data);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function history(req, res, next) {
  try {
    const sessions = await getChatHistory(req.user.id, req.params.projectId);
    res.status(200).json({ sessions });
  } catch (err) {
    next(err);
  }
}

export async function feedback(req, res, next) {
  try {
    const parsed = feedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Validation failed",
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const result = await submitMessageFeedback(req.user.id, req.params.messageId, parsed.data);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
