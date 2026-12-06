import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { ask, history, renameSession, deleteSession, feedback } from "./chat.controller.js";

const router = Router();

router.get("/projects/:projectId/chat", authenticate, history);
router.post("/projects/:projectId/chat", authenticate, ask);
router.patch("/chat/sessions/:sessionId", authenticate, renameSession);
router.delete("/chat/sessions/:sessionId", authenticate, deleteSession);
router.post("/chat/messages/:messageId/feedback", authenticate, feedback);

export default router;
