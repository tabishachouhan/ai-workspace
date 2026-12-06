import { randomUUID } from "crypto";
import { prisma } from "../../lib/prisma.js";
import { supabase } from "../../lib/supabase.js";
import { MIME_TO_DOCUMENT_TYPE } from "./document.constants.js";
import { getParser } from "./parsers/index.js";
import { chunkPages } from "./chunker.js";
import { embedText } from "../../lib/embeddings.js";

const BUCKET = "documents";
const MAX_CHUNKS = 250;
const indexingProgress = new Map();

function attachProgress(doc) {
  const progress = indexingProgress.get(doc.id);
  return progress ? { ...doc, indexingProgress: progress } : doc;
}

function notFoundError() {
  const err = new Error("Document not found");
  err.statusCode = 404;
  return err;
}

async function assertProjectOwnership(ownerId, projectId) {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project || project.ownerId !== ownerId) {
    const err = new Error("Project not found");
    err.statusCode = 404;
    throw err;
  }
}

export async function uploadDocument({ ownerId, projectId, file }) {
  await assertProjectOwnership(ownerId, projectId);

  const documentType = MIME_TO_DOCUMENT_TYPE[file.mimetype];
  const storagePath = `${projectId}/${randomUUID()}-${file.originalname}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, file.buffer, { contentType: file.mimetype });

  if (uploadError) {
    const err = new Error(`Failed to upload file: ${uploadError.message}`);
    err.statusCode = 502;
    throw err;
  }

  const document = await prisma.document.create({
    data: {
      projectId,
      uploadedById: ownerId,
      type: documentType,
      originalFilename: file.originalname,
      storageUrl: storagePath,
      sizeBytes: file.size,
      parseStatus: "PENDING",
    },
  });

  return document;
}

export async function listDocuments(ownerId, projectId) {
  await assertProjectOwnership(ownerId, projectId);
  const docs = await prisma.document.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
  });
  return docs.map(attachProgress);
}

export async function getDocument(ownerId, documentId) {
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    include: { project: true },
  });
  if (!document || document.project.ownerId !== ownerId) {
    throw notFoundError();
  }
  return attachProgress(document);
}

export async function renameDocument(ownerId, documentId, originalFilename) {
  const document = await getDocument(ownerId, documentId);
  const cleanName = String(originalFilename || "").trim().slice(0, 180);
  if (!cleanName) {
    const err = new Error("Document name is required");
    err.statusCode = 400;
    throw err;
  }
  const updated = await prisma.document.update({
    where: { id: document.id },
    data: { originalFilename: cleanName },
  });
  return attachProgress(updated);
}

export async function deleteDocument(ownerId, documentId) {
  const document = await getDocument(ownerId, documentId);
  await supabase.storage.from(BUCKET).remove([document.storageUrl]);
  await prisma.document.delete({ where: { id: document.id } });
}

export async function getDocumentPreviewUrl(ownerId, documentId) {
  const document = await getDocument(ownerId, documentId);
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(document.storageUrl, 300);

  if (error || !data?.signedUrl) {
    const err = new Error(`Failed to generate preview URL: ${error?.message || "Unknown error"}`);
    err.statusCode = 502;
    throw err;
  }

  return {
    url: data.signedUrl,
    filename: document.originalFilename,
    type: document.type,
  };
}

export async function prepareReprocess(ownerId, documentId) {
  const document = await getDocument(ownerId, documentId);
  await prisma.documentChunk.deleteMany({ where: { documentId: document.id } });
  return prisma.document.update({
    where: { id: document.id },
    data: { parseStatus: "PENDING", parseError: null },
  });
}

export async function parseDocument(documentId) {
  const document = await prisma.document.findUnique({ where: { id: documentId } });
  if (!document) return;

  await prisma.document.update({
    where: { id: documentId },
    data: { parseStatus: "PROCESSING", parseError: null },
  });
  indexingProgress.set(documentId, { stage: "Parsing PDF", processed: 0, total: 0 });

  try {
    const { data, error } = await supabase.storage.from(BUCKET).download(document.storageUrl);
    if (error) throw new Error(`Failed to download file: ${error.message}`);

    const buffer = Buffer.from(await data.arrayBuffer());
    const parser = getParser(document.type);
    const parsedPages = await parser(buffer);
    const allChunks = chunkPages(parsedPages);
    const chunks = allChunks.slice(0, MAX_CHUNKS);

    await prisma.documentChunk.deleteMany({ where: { documentId } });
    indexingProgress.set(documentId, { stage: "Indexing chunks", processed: 0, total: chunks.length });

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const embedding = await embedText(chunk.content);
      const vectorLiteral = `[${embedding.join(",")}]`;
      const metadataJson = JSON.stringify({
        pageNumber: chunk.pageNumber ?? null,
      });

      await prisma.$executeRaw`
        INSERT INTO "DocumentChunk" (id, "documentId", content, "chunkIndex", embedding, metadata, "createdAt")
        VALUES (gen_random_uuid(), ${documentId}, ${chunk.content}, ${chunk.chunkIndex}, ${vectorLiteral}::vector, ${metadataJson}::jsonb, now())
      `;

      indexingProgress.set(documentId, {
        stage: "Indexing chunks",
        processed: i + 1,
        total: chunks.length,
      });
      await new Promise((resolve) => setImmediate(resolve));
    }

    await prisma.document.update({
      where: { id: documentId },
      data: { parseStatus: "DONE" },
    });
    indexingProgress.delete(documentId);

    return chunks;
    
  } catch (err) {
    indexingProgress.delete(documentId);
    await prisma.document.update({
      where: { id: documentId },
      data: { parseStatus: "FAILED", parseError: err.message },
    });
    throw err;
  }
}