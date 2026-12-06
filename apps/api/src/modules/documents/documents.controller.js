import {
  uploadDocument,
  listDocuments,
  getDocument,
  renameDocument,
  deleteDocument,
  getDocumentPreviewUrl,
  prepareReprocess,
  parseDocument,
} from "./documents.service.js";
export async function upload(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file provided" });
    }

    const document = await uploadDocument({
      ownerId: req.user.id,
      projectId: req.params.projectId,
      file: req.file,
    });

    res.status(201).json({ document });

    // Fire-and-forget: parsing happens after the response is sent, so the
    // upload feels instant. Errors are captured on the document's own
    // parseStatus/parseError fields, not thrown back to this request.
    parseDocument(document.id).catch((err) => {
      console.error(`Failed to parse document ${document.id}:`, err.message);
    });
  } catch (err) {
    next(err);
  }
}

export async function list(req, res, next) {
  try {
    const documents = await listDocuments(req.user.id, req.params.projectId);
    res.status(200).json({ documents });
  } catch (err) {
    next(err);
  }
}

export async function getOne(req, res, next) {
  try {
    const document = await getDocument(req.user.id, req.params.id);
    res.status(200).json({ document });
  } catch (err) {
    next(err);
  }
}

export async function rename(req, res, next) {
  try {
    const document = await renameDocument(req.user.id, req.params.id, req.body?.name);
    res.status(200).json({ document });
  } catch (err) {
    next(err);
  }
}

export async function remove(req, res, next) {
  try {
    await deleteDocument(req.user.id, req.params.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function preview(req, res, next) {
  try {
    const result = await getDocumentPreviewUrl(req.user.id, req.params.id);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function reprocess(req, res, next) {
  try {
    const document = await prepareReprocess(req.user.id, req.params.id);
    res.status(202).json({ document });

    parseDocument(document.id).catch((err) => {
      console.error(`Failed to reprocess document ${document.id}:`, err.message);
    });
  } catch (err) {
    next(err);
  }
}