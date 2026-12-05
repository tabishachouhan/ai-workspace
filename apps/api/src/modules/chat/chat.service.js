import { prisma } from "../../lib/prisma.js";
import { embedText } from "../../lib/embeddings.js";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../../config/env.js";

const genAI = new GoogleGenerativeAI(env.gemini.apiKey);
const TOP_K = 5;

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

  const chunks = await prisma.$queryRaw`
    SELECT dc.id, dc.content, dc."documentId", dc.metadata, d."originalFilename",
           dc.embedding <=> ${vectorLiteral}::vector AS distance
    FROM "DocumentChunk" dc
    JOIN "Document" d ON d.id = dc."documentId"
    WHERE d."projectId" = ${projectId}
      AND dc.embedding IS NOT NULL
    ORDER BY distance ASC
    LIMIT ${TOP_K}
  `;

  return chunks;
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
  };
}

function buildPrompt(question, chunks) {
  const context = chunks
    .map((c, i) => {
      const page = c.metadata?.pageNumber ? `, Page ${c.metadata.pageNumber}` : "";
      return `[${i + 1}] (from ${c.originalFilename}${page})\n${c.content}`;
    })
    .join("\n\n");

  return `You are answering questions using ONLY the context below, extracted from the user's own uploaded documents. If the answer isn't in the context, say so honestly - do not make anything up.

Context:
${context}

Question: ${question}

Answer clearly using clean Markdown formatting: use **bold** for key names, terms, and metrics, and use concise bullet lists where appropriate. Cite sources inline like [1] or [1, Page 2] where relevant.`;
}

export async function askQuestion(ownerId, projectId, { question, sessionId }) {
  await assertProjectOwnership(ownerId, projectId);

  let session;
  if (sessionId) {
    session = await prisma.chatSession.findUnique({ where: { id: sessionId } });
    if (!session || session.projectId !== projectId || session.userId !== ownerId) {
      const err = new Error("Chat session not found");
      err.statusCode = 404;
      throw err;
    }
  } else {
    session = await prisma.chatSession.create({
      data: { projectId, userId: ownerId },
    });
  }

  await prisma.chatMessage.create({
    data: { sessionId: session.id, role: "USER", content: question },
  });

  const questionEmbedding = await embedText(question);
  const chunks = await findRelevantChunks(projectId, questionEmbedding);

  let answer;
  let citedChunkIds = [];
  let citations = [];

  if (chunks.length === 0) {
    answer = "I don't have any processed documents in this project yet to answer from.";
  } else {
    const prompt = buildPrompt(question, chunks);
    const model = genAI.getGenerativeModel({ model: "gemini-3.6-flash" });
    const result = await model.generateContent(prompt);
    answer = result.response.text();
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
    new Set(
      sessions.flatMap((s) =>
        s.messages.flatMap((m) => m.citedChunkIds || [])
      )
    )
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
      title: pairs[0]?.question || "Conversation",
      queries: pairs,
    };
  });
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
