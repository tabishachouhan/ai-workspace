import { prisma } from "../../lib/prisma.js";
import { embedText } from "../../lib/embeddings.js";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../../config/env.js";

const genAI = new GoogleGenerativeAI(env.gemini.apiKey);
const TOP_K = 8;
const MAX_DISTANCE = 0.78;
const GEMINI_TIMEOUT_MS = 30000;

async function assertProjectOwnership(ownerId, projectId) {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project || project.ownerId !== ownerId) {
    const err = new Error("Project not found");
    err.statusCode = 404;
    throw err;
  }
}

async function findRelevantChunks(projectId, questionEmbedding) {
  const vectorLiteral = `[${questionEmbedding.join(",")}]`;

  const rawChunks = await prisma.$queryRaw`
    SELECT dc.id, dc.content, dc."documentId", dc.metadata, d."originalFilename",
           dc.embedding <=> ${vectorLiteral}::vector AS distance
    FROM "DocumentChunk" dc
    JOIN "Document" d ON d.id = dc."documentId"
    WHERE d."projectId" = ${projectId}
      AND d."parseStatus" = 'DONE'
      AND dc.embedding IS NOT NULL
    ORDER BY distance ASC
    LIMIT ${TOP_K}
  `;

  // Filter out clearly irrelevant chunks while keeping at least the top 3 if any exist
  const filtered = rawChunks.filter((c, idx) => idx < 3 || Number(c.distance) <= MAX_DISTANCE);
  return filtered;
}

function formatCitation(chunk, index) {
  const pageNumber = chunk.metadata?.pageNumber ?? null;
  const text = String(chunk.content || "").trim();
  const snippet = text.length > 220 ? `${text.slice(0, 220)}...` : text;

  return {
    index: index + 1,
    id: chunk.id,
    documentId: chunk.documentId,
    filename: chunk.originalFilename || chunk.document?.originalFilename || "Document",
    pageNumber,
    snippet,
    highlightText: text.slice(0, 120),
  };
}

function buildPrompt(question, chunks, recentTurns = []) {
  const context = chunks
    .map((c, i) => {
      const page = c.metadata?.pageNumber ? `, Page ${c.metadata.pageNumber}` : "";
      return `[${i + 1}] (from ${c.originalFilename}${page})\n${c.content}`;
    })
    .join("\n\n");

  const historyBlock =
    recentTurns.length > 0
      ? `\nRecent Conversation Context:\n${recentTurns
          .map((t) => `${t.role === "USER" ? "User" : "Assistant"}: ${t.content}`)
          .join("\n")}\n`
      : "";

  return `You are a careful document research assistant. Answer the user's question using ONLY the source excerpts below (and recent conversation context for resolving pronouns/follow-ups).
Rules:
1. If the answer is NOT present in the provided source excerpts, say clearly: "I couldn't find an answer to that in your uploaded documents." Do NOT guess or use outside knowledge.
2. Format your answer in clean Markdown: use **bold** for key names, terms, and figures, and use bullet lists where appropriate.
3. Cite supporting sources inline like [1] or [1, Page 2].
${historyBlock}
Source Excerpts:
${context}

Question: ${question}`;
}

async function generateWithTimeoutAndRetry(prompt, retries = 1) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
    try {
      const model = genAI.getGenerativeModel({ model: "gemini-3.6-flash" });
      const result = await Promise.race([
        model.generateContent(prompt, { signal: controller.signal }),
        new Promise((_, reject) =>
          controller.signal.addEventListener("abort", () =>
            reject(Object.assign(new Error("AI request timed out. Please try again."), { statusCode: 504 }))
          )
        ),
      ]);
      clearTimeout(timer);
      return result.response.text();
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      const isTransient = err.statusCode === 504 || err.status === 429 || err.status >= 500;
      if (!isTransient || attempt === retries) break;
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  const wrapped = new Error(lastError?.message || "Failed to generate AI response");
  wrapped.statusCode = lastError?.statusCode || 502;
  throw wrapped;
}

export async function askQuestion(ownerId, projectId, { question, sessionId }) {
  await assertProjectOwnership(ownerId, projectId);

  let session;
  let recentTurns = [];
  if (sessionId) {
    session = await prisma.chatSession.findUnique({ where: { id: sessionId } });
    if (!session || session.projectId !== projectId || session.userId !== ownerId) {
      const err = new Error("Chat session not found");
      err.statusCode = 404;
      throw err;
    }
    const prior = await prisma.chatMessage.findMany({
      where: { sessionId: session.id },
      orderBy: { createdAt: "desc" },
      take: 6,
    });
    recentTurns = prior.reverse();
  } else {
    session = await prisma.chatSession.create({
      data: { projectId, userId: ownerId, title: question.slice(0, 80) },
    });
  }

  await prisma.chatMessage.create({
    data: { sessionId: session.id, role: "USER", content: question },
  });

  // Check if project has any failed or processing documents
  const projectDocs = await prisma.document.findMany({
    where: { projectId },
    select: { parseStatus: true },
  });

  const questionEmbedding = await embedText(question);
  const chunks = await findRelevantChunks(projectId, questionEmbedding);

  let answer;
  let citedChunkIds = [];
  let citations = [];

  if (chunks.length === 0) {
    const hasFailed = projectDocs.some((d) => d.parseStatus === "FAILED");
    const hasPending = projectDocs.some(
      (d) => d.parseStatus === "PENDING" || d.parseStatus === "PROCESSING"
    );
    if (hasPending) {
      answer = "Your documents are still indexing. Please wait a few seconds and try again.";
    } else if (hasFailed && !projectDocs.some((d) => d.parseStatus === "DONE")) {
      answer = "Document processing failed for the uploaded files. Please re-index or re-upload the PDF.";
    } else {
      answer = "I don't have any indexed document content in this project yet to answer from.";
    }
  } else {
    const prompt = buildPrompt(question, chunks, recentTurns);
    answer = await generateWithTimeoutAndRetry(prompt, 1);
    citedChunkIds = chunks.map((c) => c.id);
    citations = chunks.map((c, i) => formatCitation(c, i));
  }

  const assistantMsg = await prisma.chatMessage.create({
    data: { sessionId: session.id, role: "ASSISTANT", content: answer, citedChunkIds },
  });

  return {
    sessionId: session.id,
    messageId: assistantMsg.id,
    answer,
    citedChunkIds,
    citations,
  };
}

export async function getChatHistory(ownerId, projectId) {
  await assertProjectOwnership(ownerId, projectId);

  const sessions = await prisma.chatSession.findMany({
    where: { projectId, userId: ownerId },
    orderBy: { createdAt: "desc" },
    include: {
      messages: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  const allChunkIds = Array.from(
    new Set(sessions.flatMap((s) => s.messages.flatMap((m) => m.citedChunkIds || [])))
  );

  const chunkMap = new Map();
  if (allChunkIds.length > 0) {
    const chunkRows = await prisma.documentChunk.findMany({
      where: { id: { in: allChunkIds } },
      select: {
        id: true,
        documentId: true,
        content: true,
        metadata: true,
        document: { select: { originalFilename: true } },
      },
    });
    for (const row of chunkRows) {
      chunkMap.set(row.id, row);
    }
  }

  return sessions.map((session) => {
    const pairs = [];
    for (let i = 0; i < session.messages.length; i++) {
      const msg = session.messages[i];
      if (msg.role === "USER") {
        const nextMsg = session.messages[i + 1];
        if (nextMsg && nextMsg.role === "ASSISTANT") {
          const citations = (nextMsg.citedChunkIds || [])
            .map((id) => chunkMap.get(id))
            .filter(Boolean)
            .map((c, idx) => formatCitation(c, idx));

          pairs.push({
            messageId: nextMsg.id,
            question: msg.content,
            answer: nextMsg.content,
            citedChunkIds: nextMsg.citedChunkIds || [],
            citations,
            feedbackHelpful: nextMsg.feedbackHelpful ?? null,
            feedbackNote: nextMsg.feedbackNote ?? null,
            timestamp: nextMsg.createdAt,
            isError: false,
          });
          i++;
        }
      }
    }

    return {
      id: session.id,
      createdAt: session.createdAt,
      title: session.title || pairs[0]?.question || "Conversation",
      queries: pairs,
    };
  });
}

export async function renameChatSession(ownerId, sessionId, title) {
  const session = await prisma.chatSession.findUnique({ where: { id: sessionId } });
  if (!session || session.userId !== ownerId) {
    const err = new Error("Chat session not found");
    err.statusCode = 404;
    throw err;
  }
  const updated = await prisma.chatSession.update({
    where: { id: sessionId },
    data: { title: title.trim() },
  });
  return { id: updated.id, title: updated.title };
}

export async function deleteChatSession(ownerId, sessionId) {
  const session = await prisma.chatSession.findUnique({ where: { id: sessionId } });
  if (!session || session.userId !== ownerId) {
    const err = new Error("Chat session not found");
    err.statusCode = 404;
    throw err;
  }
  await prisma.chatSession.delete({ where: { id: sessionId } });
}

export async function submitMessageFeedback(ownerId, messageId, { helpful, note }) {
  const message = await prisma.chatMessage.findUnique({
    where: { id: messageId },
    include: { session: true },
  });

  if (!message || message.session.userId !== ownerId || message.role !== "ASSISTANT") {
    const err = new Error("Message not found");
    err.statusCode = 404;
    throw err;
  }

  const updated = await prisma.chatMessage.update({
    where: { id: messageId },
    data: {
      feedbackHelpful: helpful,
      feedbackNote: note ?? null,
    },
  });

  return {
    messageId: updated.id,
    feedbackHelpful: updated.feedbackHelpful,
    feedbackNote: updated.feedbackNote,
  };
}
