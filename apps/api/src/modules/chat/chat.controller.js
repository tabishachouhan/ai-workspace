import { askQuestionSchema, feedbackSchema, renameSessionSchema } from "./chat.validation.js";
import {
  askQuestion,
  getChatHistory,
  renameChatSession,
  deleteChatSession,
  submitMessageFeedback,
} from "./chat.service.js";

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

export async function renameSession(req, res, next) {
  try {
    const parsed = renameSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Validation failed",
        details: parsed.error.flatten().fieldErrors,
      });
    }
    const result = await renameChatSession(req.user.id, req.params.sessionId, parsed.data.title);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function deleteSession(req, res, next) {
  try {
    await deleteChatSession(req.user.id, req.params.sessionId);
    res.status(204).send();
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
