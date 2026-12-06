import { useState, useRef, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  Upload,
  FileText,
  BookOpenCheck,
  Send,
  Square,
  Sparkles,
  ShieldCheck,
  Copy,
  Trash2,
  Download,
  Loader2,
  RotateCcw,
  RefreshCw,
  Pencil,
  Check,
  X,
  ThumbsUp,
  ThumbsDown,
  MessageSquarePlus,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import {
  useDocuments,
  useUploadDocument,
  useRenameDocument,
  useDeleteDocument,
  useReprocessDocument,
  fetchDocumentPreview,
} from "../documents/useDocuments";
import PdfViewer from "../documents/PdfViewer";
import { useChat } from "../chat/useChat";
import MarkdownRenderer from "../chat/MarkdownRenderer";
import DashboardBackground from "./DashboardBackground";
import ThemeToggle from "../theme/ThemeToggle";
import "./workspace.css";

const promptStarters = [
  {
    number: "01",
    title: "Executive Summary",
    description: "Synthesize key findings, roles, and conclusions.",
    prompt: "Provide an executive summary of this document with key takeaways in bullet points.",
  },
  {
    number: "02",
    title: "Qualifications & Skills",
    description: "Extract highlighted credentials and track record.",
    prompt: "What are the primary qualifications, skills, and achievements highlighted in this document?",
  },
  {
    number: "03",
    title: "Key Metrics & Dates",
    description: "Identify quantifiable data points and timelines.",
    prompt: "Extract all specific metrics, numbers, and key dates mentioned in this document.",
  },
];

function downloadBlob(content, mimeType, filename) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function formatBytes(bytes) {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ProjectDetailPage() {
  const { projectId } = useParams();
  const {
    data: documents,
    isLoading,
    isError: docsError,
    refetch: refetchDocs,
  } = useDocuments(projectId);
  const uploadDocument = useUploadDocument(projectId);
  const renameDocument = useRenameDocument(projectId);
  const deleteDocument = useDeleteDocument(projectId);
  const reprocessDocument = useReprocessDocument(projectId);
  const {
    sessions,
    sessionId,
    queries,
    sendMessage,
    stopGenerating,
    loading: chatLoading,
    historyLoading,
    historyError,
    reloadHistory,
    selectSession,
    startNewChat,
    renameSession,
    deleteSession,
    submitFeedback,
  } = useChat(projectId);

  const [question, setQuestion] = useState("");
  const [exportFormat, setExportFormat] = useState("md");
  const [replaceDocId, setReplaceDocId] = useState(null);
  const [selectedDocId, setSelectedDocId] = useState(null);
  const [viewerUrl, setViewerUrl] = useState(null);
  const [viewerPage, setViewerPage] = useState(null);
  const [viewerHighlight, setViewerHighlight] = useState("");
  const [viewerLoading, setViewerLoading] = useState(false);

  // Document rename & delete confirmation state
  const [renamingDocId, setRenamingDocId] = useState(null);
  const [renameDocValue, setRenameDocValue] = useState("");
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState(null);

  // Session rename, delete & new-chat confirmation state
  const [renamingSessionId, setRenamingSessionId] = useState(null);
  const [renameSessionValue, setRenameSessionValue] = useState("");
  const [confirmDeleteSessionId, setConfirmDeleteSessionId] = useState(null);
  const [confirmNewChat, setConfirmNewChat] = useState(false);

  // Feedback & citations UI
  const [activeFeedbackId, setActiveFeedbackId] = useState(null);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [expandedCitationKey, setExpandedCitationKey] = useState(null);

  const fileInputRef = useRef(null);
  const replaceInputRef = useRef(null);
  const searchInputRef = useRef(null);
  const chatEndRef = useRef(null);
  const prefersReducedMotion = useReducedMotion();

  const selectedDoc =
    documents?.find((d) => d.id === selectedDocId) || documents?.[0] || null;

  useEffect(() => {
    let cancelled = false;
    async function loadViewer() {
      if (!selectedDoc) {
        setViewerUrl(null);
        return;
      }
      setViewerLoading(true);
      try {
        const data = await fetchDocumentPreview(selectedDoc.id);
        if (!cancelled) {
          setViewerUrl(data.url);
        }
      } catch {
        if (!cancelled) setViewerUrl(null);
      } finally {
        if (!cancelled) setViewerLoading(false);
      }
    }
    loadViewer();
    return () => {
      cancelled = true;
    };
  }, [selectedDoc?.id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [queries.length, chatLoading]);

  function handleFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    uploadDocument.mutate(file, {
      onSuccess: (doc) => {
        setSelectedDocId(doc.id);
        setViewerPage(null);
        setViewerHighlight("");
        toast.success("File uploaded, indexing sources...");
      },
      onError: (err) => toast.error(err.response?.data?.error || "Upload failed"),
    });
    e.target.value = "";
  }

  async function handleReplaceSelect(e) {
    const file = e.target.files?.[0];
    const targetId = replaceDocId;
    e.target.value = "";
    setReplaceDocId(null);
    if (!file || !targetId) return;

    try {
      await deleteDocument.mutateAsync(targetId);
      const uploaded = await uploadDocument.mutateAsync(file);
      setSelectedDocId(uploaded.id);
      setViewerPage(null);
      setViewerHighlight("");
      toast.success("Document re-uploaded and indexing...");
    } catch (err) {
      toast.error(err.response?.data?.error || "Re-upload failed");
    }
  }

  function handleSaveDocRename(e, documentId) {
    e.preventDefault();
    if (!renameDocValue.trim()) return;
    renameDocument.mutate(
      { documentId, name: renameDocValue.trim() },
      {
        onSuccess: () => {
          setRenamingDocId(null);
          toast.success("Document renamed");
        },
        onError: (err) => toast.error(err.response?.data?.error || "Rename failed"),
      }
    );
  }

  function handleReprocess(documentId) {
    reprocessDocument.mutate(documentId, {
      onSuccess: () => toast.success("Re-indexing document..."),
      onError: (err) => toast.error(err.response?.data?.error || "Failed to re-index"),
    });
  }

  function handleConfirmDeleteDoc(documentId) {
    deleteDocument.mutate(documentId, {
      onSuccess: () => {
        setConfirmDeleteDocId(null);
        if (selectedDocId === documentId) {
          setSelectedDocId(null);
          setViewerUrl(null);
        }
        toast.success("Document removed");
      },
      onError: () => toast.error("Failed to delete document"),
    });
  }

  async function handleJumpToCitation(citation) {
    const { documentId, pageNumber, highlightText, snippet } = citation;
    if (!documentId) return;
    setSelectedDocId(documentId);
    setViewerPage(pageNumber || 1);
    setViewerHighlight(highlightText || snippet || "");

    if (selectedDoc?.id !== documentId || !viewerUrl) {
      setViewerLoading(true);
      try {
        const data = await fetchDocumentPreview(documentId);
        setViewerUrl(data.url);
      } catch {
        toast.error("Could not load cited document");
      } finally {
        setViewerLoading(false);
      }
    }
  }

  function handleAsk(e) {
    e.preventDefault();
    if (!question.trim() || chatLoading) return;
    sendMessage(question);
    setQuestion("");
  }

  function handleRequestNewChat() {
    if (chatLoading || question.trim()) {
      setConfirmNewChat(true);
      return;
    }
    startNewChat();
  }

  async function handleSaveSessionRename(e, id) {
    e.preventDefault();
    if (!renameSessionValue.trim()) return;
    try {
      await renameSession(id, renameSessionValue.trim());
      setRenamingSessionId(null);
      toast.success("Chat renamed");
    } catch {
      toast.error("Failed to rename chat");
    }
  }

  async function handleConfirmDeleteSession(id) {
    try {
      await deleteSession(id);
      setConfirmDeleteSessionId(null);
      toast.success("Chat deleted");
    } catch {
      toast.error("Failed to delete chat");
    }
  }

  function handlePromptClick(promptText) {
    setQuestion(promptText);
    searchInputRef.current?.focus();
  }

  function handleCopy(text) {
    navigator.clipboard.writeText(text);
    toast.success("Briefing copied to clipboard");
  }

  async function handleHelpfulFeedback(messageId, helpful) {
    if (!messageId) return;
    if (helpful) {
      try {
        await submitFeedback(messageId, { helpful: true });
        if (activeFeedbackId === messageId) setActiveFeedbackId(null);
        toast.success("Thanks for your feedback");
      } catch {
        toast.error("Failed to save feedback");
      }
      return;
    }
    setActiveFeedbackId((prev) => (prev === messageId ? null : messageId));
    setFeedbackNote("");
  }

  async function handleSubmitNegativeFeedback(e, messageId) {
    e.preventDefault();
    try {
      await submitFeedback(messageId, { helpful: false, note: feedbackNote });
      setActiveFeedbackId(null);
      setFeedbackNote("");
      toast.success("Feedback recorded");
    } catch {
      toast.error("Failed to save feedback");
    }
  }

  function buildFindingsHtml() {
    const rows = queries
      .map((q, i) => {
        const sourceLine = q.isError
          ? ""
          : `<p style="color:#4f46e5;font-size:12px;font-weight:bold;">Verified against ${q.citedChunkIds.length} source${q.citedChunkIds.length === 1 ? "" : "s"}</p>`;
        return `<h2 style="font-size:18px;margin:24px 0 8px;">${i + 1}. ${q.question}</h2><p style="line-height:1.7;color:#222;">${q.answer.replace(/\n/g, "<br/>")}</p>${sourceLine}`;
      })
      .join("");
    return `<html><head><meta charset="utf-8"><title>AI Workspace Findings</title></head><body style="font-family:'Inter',system-ui,sans-serif;color:#111;max-width:740px;margin:40px auto;padding:0 20px;"><h1 style="font-size:26px;border-bottom:2px solid #4f46e5;padding-bottom:10px;">AI Workspace Findings Dossier</h1><p style="color:#666;font-size:12px;">Exported ${new Date().toLocaleString()}</p><hr style="border:0;border-top:1px solid #eee;margin:20px 0;"/>${rows}</body></html>`;
  }

  function handleExport() {
    if (queries.length === 0) {
      toast.error("No findings to export yet");
      return;
    }

    const filenameBase = `findings-${projectId.slice(0, 8)}`;

    if (exportFormat === "md") {
      const lines = [`# AI Workspace Findings Dossier`, ``, `_Exported ${new Date().toLocaleString()}_`, ``];
      queries.forEach((q, i) => {
        lines.push(`## ${i + 1}. ${q.question}`, ``, q.answer, ``);
        if (!q.isError) lines.push(`*Verified against ${q.citedChunkIds.length} source${q.citedChunkIds.length === 1 ? "" : "s"}*`, ``);
      });
      downloadBlob(lines.join("\n"), "text/markdown", `${filenameBase}.md`);
    } else if (exportFormat === "txt") {
      const lines = [`AI Workspace Findings Dossier`, `Exported ${new Date().toLocaleString()}`, ``];
      queries.forEach((q, i) => {
        lines.push(`${i + 1}. ${q.question}`, ``, q.answer, ``);
      });
      downloadBlob(lines.join("\n"), "text/plain", `${filenameBase}.txt`);
    } else if (exportFormat === "doc") {
      downloadBlob(buildFindingsHtml(), "application/msword", `${filenameBase}.doc`);
    } else if (exportFormat === "pdf") {
      const printWindow = window.open("", "_blank");
      if (!printWindow) {
        toast.error("Please allow popups to export as PDF");
        return;
      }
      printWindow.document.write(buildFindingsHtml());
      printWindow.document.close();
      printWindow.onload = () => printWindow.print();
    }

    toast.success("Export generated");
  }

  const hasDocs = documents && documents.length > 0;
  const allDone = hasDocs && documents.every((d) => d.parseStatus === "DONE");

  return (
    <div className="workspace-shell">
      <DashboardBackground />

      {/* Top Navigation Bar */}
      <header className="workspace-topbar">
        <div className="workspace-topbar-left">
          <Link to="/dashboard" className="workspace-back" style={{ marginBottom: 0 }}>
            <ArrowLeft size={13} />
            <span>Projects</span>
          </Link>
          <span className="workspace-title-chip">
            <Sparkles size={13} />
            <span>AI Workspace</span>
          </span>
        </div>

        <div className="workspace-topbar-right">
          <div className="export-group">
            <select
              className="export-select"
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value)}
              aria-label="Export format"
            >
              <option value="md">Markdown (.md)</option>
              <option value="txt">Plain Text (.txt)</option>
              <option value="doc">Word (.doc)</option>
              <option value="pdf">PDF Dossier</option>
            </select>
            <button
              type="button"
              className="export-button"
              onClick={handleExport}
              disabled={queries.length === 0}
            >
              <Download size={13} />
              <span>Export</span>
            </button>
          </div>
          <ThemeToggle />
        </div>
      </header>

      {/* 3-Pane Workspace Grid */}
      <div className="workspace-3pane">
        {/* LEFT PANE: Sources */}
        <aside className="workspace-sidebar">
          <div className="docs-heading-row" style={{ marginBottom: 14 }}>
            <div>
              <p className="docs-kicker">YOUR SOURCES</p>
              <h2 className="docs-heading" style={{ fontSize: 28 }}>Documents</h2>
            </div>
            <span className="docs-count-pill">{documents?.length || 0} active</span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf"
            onChange={handleFileSelect}
            style={{ display: "none" }}
          />
          <input
            ref={replaceInputRef}
            type="file"
            accept=".pdf"
            onChange={handleReplaceSelect}
            style={{ display: "none" }}
          />

          <button
            type="button"
            className="upload-dropzone"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadDocument.isPending}
          >
            <div className="upload-dropzone-icon">
              {uploadDocument.isPending ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Upload size={16} />
              )}
            </div>
            <div className="upload-dropzone-text">
              <b>
                {uploadDocument.isPending
                  ? `Uploading... ${uploadDocument.uploadProgress}%`
                  : "Upload source PDF"}
              </b>
              <span>Browse PDF files</span>
            </div>
          </button>

          {uploadDocument.isPending && (
            <div className="progress-track" aria-label="Upload progress">
              <div
                className="progress-fill"
                style={{ width: `${Math.max(8, uploadDocument.uploadProgress)}%` }}
              />
            </div>
          )}

          {isLoading && (
            <div className="doc-skeleton-list" aria-hidden="true">
              {[1, 2].map((n) => (
                <div className="doc-card doc-skeleton" key={n}>
                  <div className="doc-card-badge" />
                  <div className="doc-card-info">
                    <div className="skeleton-line" style={{ width: "70%" }} />
                    <div className="skeleton-line" style={{ width: "40%", marginTop: 6 }} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {docsError && (
            <div className="inline-error-banner">
              <AlertCircle size={15} />
              <span>Failed to load documents.</span>
              <button type="button" onClick={() => refetchDocs()}>
                Retry
              </button>
            </div>
          )}

          {!isLoading && !docsError && !hasDocs && (
            <div className="upload-empty-hint">
              <Upload size={22} />
              <strong>No documents uploaded yet</strong>
              <span>Upload a PDF above to inspect pages and ask source-grounded questions.</span>
            </div>
          )}

          <div className="doc-list-scroll">
            {documents?.map((doc) => {
              const isSelected = selectedDoc?.id === doc.id;
              const prog = doc.indexingProgress;
              const pct =
                prog && prog.total > 0
                  ? Math.round((prog.processed / prog.total) * 100)
                  : null;

              return (
                <div
                  className={`doc-card ${isSelected ? "selected" : ""}`}
                  key={doc.id}
                  onClick={() => {
                    setSelectedDocId(doc.id);
                    setViewerPage(null);
                    setViewerHighlight("");
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      setSelectedDocId(doc.id);
                      setViewerPage(null);
                      setViewerHighlight("");
                    }
                  }}
                >
                  <div className="doc-card-top">
                    <div className="doc-card-badge">
                      <FileText size={16} />
                    </div>

                    <div className="doc-card-info">
                      {renamingDocId === doc.id ? (
                        <form
                          className="inline-rename-form"
                          onClick={(e) => e.stopPropagation()}
                          onSubmit={(e) => handleSaveDocRename(e, doc.id)}
                        >
                          <input
                            value={renameDocValue}
                            onChange={(e) => setRenameDocValue(e.target.value)}
                            autoFocus
                          />
                          <button type="submit" aria-label="Save name">
                            <Check size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingDocId(null)}
                            aria-label="Cancel rename"
                          >
                            <X size={12} />
                          </button>
                        </form>
                      ) : (
                        <p className="doc-card-name" title={doc.originalFilename}>
                          {doc.originalFilename}
                        </p>
                      )}
                      <span className="doc-card-type">
                        {formatBytes(doc.sizeBytes)} ·{" "}
                        {new Date(doc.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  <div className="doc-card-bottom">
                    <span className={`status-pill status-${doc.parseStatus}`}>
                      <span className="status-dot" />
                      {doc.parseStatus === "DONE"
                        ? "Indexed"
                        : doc.parseStatus === "PROCESSING"
                        ? pct !== null
                          ? `Indexing ${pct}%`
                          : "Indexing..."
                        : doc.parseStatus}
                    </span>

                    <div
                      className="doc-card-actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="doc-action-btn"
                        onClick={() => {
                          setRenamingDocId(doc.id);
                          setRenameDocValue(doc.originalFilename);
                        }}
                        aria-label="Rename document"
                        title="Rename PDF"
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        type="button"
                        className="doc-action-btn"
                        onClick={() => handleReprocess(doc.id)}
                        disabled={reprocessDocument.isPending}
                        aria-label="Re-index document"
                        title="Re-index PDF"
                      >
                        <RotateCcw size={12} />
                      </button>
                      <button
                        type="button"
                        className="doc-action-btn"
                        onClick={() => {
                          setReplaceDocId(doc.id);
                          replaceInputRef.current?.click();
                        }}
                        aria-label="Re-upload document"
                        title="Replace / Re-upload PDF"
                      >
                        <RefreshCw size={12} />
                      </button>
                      <button
                        type="button"
                        className="doc-delete"
                        onClick={() => setConfirmDeleteDocId(doc.id)}
                        aria-label="Delete document"
                        title="Delete source"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>

                  {(doc.parseStatus === "PROCESSING" || doc.parseStatus === "PENDING") && (
                    <div className="progress-track" style={{ marginTop: 4, marginBottom: 0 }}>
                      <div
                        className="progress-fill"
                        style={{ width: `${pct !== null ? Math.max(10, pct) : 35}%` }}
                      />
                    </div>
                  )}

                  {doc.parseStatus === "FAILED" && (
                    <p className="doc-parse-error" title={doc.parseError || "Processing failed"}>
                      {doc.parseError || "Processing failed. Click Re-index or Re-upload."}
                    </p>
                  )}

                  {confirmDeleteDocId === doc.id && (
                    <div
                      className="inline-confirm-bar"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span>Delete this PDF?</span>
                      <button
                        type="button"
                        className="confirm-yes"
                        onClick={() => handleConfirmDeleteDoc(doc.id)}
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDocId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* CENTER PANE: Interactive PDF.js Viewer */}
        <section className="workspace-viewer-pane">
          <div className="viewer-header">
            <div style={{ minWidth: 0 }}>
              <p className="panel-kicker">SOURCE VIEWER</p>
              <h2 className="viewer-title" title={selectedDoc?.originalFilename || ""}>
                {selectedDoc ? selectedDoc.originalFilename : "No source selected"}
              </h2>
            </div>
            {viewerUrl && (
              <a
                href={viewerPage ? `${viewerUrl}#page=${viewerPage}` : viewerUrl}
                target="_blank"
                rel="noreferrer"
                className="export-button"
                title="Open PDF in new tab"
              >
                <ExternalLink size={13} />
                <span>Open</span>
              </a>
            )}
          </div>

          <div className="viewer-frame-wrap">
            {viewerLoading ? (
              <div className="viewer-placeholder">
                <Loader2 size={24} className="animate-spin" />
                <p>Loading PDF...</p>
              </div>
            ) : viewerUrl ? (
              <PdfViewer
                url={viewerUrl}
                targetPage={viewerPage}
                highlightText={viewerHighlight}
              />
            ) : (
              <div className="viewer-placeholder">
                <FileText size={32} />
                <p>Upload or select a PDF on the left to read, search, and verify citations.</p>
              </div>
            )}
          </div>

          {selectedDoc && (
            <div className="doc-metadata-strip">
              <div>
                <span>SIZE</span>
                <b>{formatBytes(selectedDoc.sizeBytes)}</b>
              </div>
              <div>
                <span>TYPE</span>
                <b>PDF</b>
              </div>
              <div>
                <span>STATUS</span>
                <b style={{ color: selectedDoc.parseStatus === "DONE" ? "var(--wp-mint)" : "inherit" }}>
                  {selectedDoc.parseStatus === "DONE" ? "Indexed" : selectedDoc.parseStatus}
                </b>
              </div>
              <div>
                <span>UPLOADED</span>
                <b>{new Date(selectedDoc.createdAt).toLocaleDateString()}</b>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT PANE: Document Intelligence Chat Dock */}
        <section className="workspace-chat-dock">
          <div className="chat-dock-header">
            <div>
              <p className="panel-kicker">ASSISTANT</p>
              <h2>Document Intelligence</h2>
            </div>
            <div className="panel-status-pill">
              <span
                className={`status-beacon ${
                  allDone ? "done" : hasDocs ? "processing" : "idle"
                }`}
              />
              <span>{allDone ? "Ready" : hasDocs ? "Indexing" : "Idle"}</span>
            </div>
          </div>

          {/* Session History Bar with Rename / Delete / New Chat Confirm */}
          <div className="session-bar">
            <div className="session-pills">
              <button
                type="button"
                className={`session-pill ${sessionId === null ? "active" : ""}`}
                onClick={handleRequestNewChat}
              >
                <MessageSquarePlus size={12} />
                <span>New chat</span>
              </button>

              {sessions.map((s) => (
                <div key={s.id} className="session-pill-wrap">
                  {renamingSessionId === s.id ? (
                    <form
                      className="inline-rename-form"
                      onSubmit={(e) => handleSaveSessionRename(e, s.id)}
                    >
                      <input
                        value={renameSessionValue}
                        onChange={(e) => setRenameSessionValue(e.target.value)}
                        autoFocus
                      />
                      <button type="submit" aria-label="Save chat title">
                        <Check size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingSessionId(null)}
                        aria-label="Cancel"
                      >
                        <X size={11} />
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      className={`session-pill ${sessionId === s.id ? "active" : ""}`}
                      onClick={() => selectSession(s.id)}
                      title={s.title}
                    >
                      <span>{s.title}</span>
                    </button>
                  )}

                  {sessionId === s.id && renamingSessionId !== s.id && (
                    <div className="session-actions">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingSessionId(s.id);
                          setRenameSessionValue(s.title);
                        }}
                        title="Rename chat"
                        aria-label="Rename chat"
                      >
                        <Pencil size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSessionId(s.id)}
                        title="Delete chat"
                        aria-label="Delete chat"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {confirmNewChat && (
              <div className="inline-confirm-bar" style={{ marginTop: 8 }}>
                <span>Start a new chat? Unsent input or generation will be cleared.</span>
                <button
                  type="button"
                  className="confirm-yes"
                  onClick={() => {
                    setConfirmNewChat(false);
                    setQuestion("");
                    startNewChat();
                  }}
                >
                  New Chat
                </button>
                <button type="button" onClick={() => setConfirmNewChat(false)}>
                  Keep
                </button>
              </div>
            )}

            {confirmDeleteSessionId && (
              <div className="inline-confirm-bar" style={{ marginTop: 8 }}>
                <span>Delete this conversation permanently?</span>
                <button
                  type="button"
                  className="confirm-yes"
                  onClick={() => handleConfirmDeleteSession(confirmDeleteSessionId)}
                >
                  Delete
                </button>
                <button type="button" onClick={() => setConfirmDeleteSessionId(null)}>
                  Cancel
                </button>
              </div>
            )}
          </div>

          {/* Scrollable Chat Messages */}
          <div className="chat-dock-scroll">
            {historyLoading && queries.length === 0 && (
              <div className="chat-thinking-card">
                <Loader2 size={16} className="animate-spin" />
                <p>Loading conversation history...</p>
              </div>
            )}

            {historyError && (
              <div className="inline-error-banner" style={{ marginBottom: 16 }}>
                <AlertCircle size={15} />
                <span>{historyError}</span>
                <button type="button" onClick={reloadHistory}>
                  Retry
                </button>
              </div>
            )}

            {!historyLoading && queries.length === 0 && !chatLoading && (
              <div className="chat-empty" style={{ padding: "18px 4px" }}>
                <div className="chat-empty-beacon" style={{ width: 52, height: 52, marginBottom: 14 }}>
                  <BookOpenCheck size={22} />
                </div>
                <h3 style={{ fontSize: 26 }}>Ask your sources.</h3>
                <p style={{ fontSize: 13, marginBottom: 18 }}>
                  Receive source-grounded Markdown briefings with verifiable page citations.
                </p>
                <div className="chat-step-list">
                  {promptStarters.map((starter) => (
                    <div
                      className="chat-step-card"
                      key={starter.number}
                      onClick={() => handlePromptClick(starter.prompt)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === "Enter" && handlePromptClick(starter.prompt)}
                    >
                      <div className="chat-step-left">
                        <span className="chat-step-badge">{starter.number}</span>
                        <div className="chat-step-content">
                          <b>{starter.title}</b>
                          <span>{starter.description}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {queries.map((q, i) => (
              <div className="chat-exchange" key={q.messageId || i}>
                <div className="user-msg-row">
                  <div className="user-msg-bubble">
                    <p>{q.question}</p>
                  </div>
                  <span className="msg-time">
                    {q.timestamp.toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>

                <motion.div
                  className={`assistant-msg-card ${q.isError ? "error" : ""}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="assistant-msg-head">
                    <span className="assistant-avatar">
                      <Sparkles size={12} />
                    </span>
                    <strong>AI Workspace Assistant</strong>
                  </div>

                  <div className="assistant-msg-content">
                    <MarkdownRenderer content={q.answer} />
                  </div>

                  {!q.isError && q.citations && q.citations.length > 0 && (
                    <div className="citations-block">
                      <p className="citations-heading">Citations (click to highlight page)</p>
                      <div className="citations-pills">
                        {q.citations.map((cit, idx) => {
                          const key = `${q.messageId || i}-${cit.id}`;
                          const isExpanded = expandedCitationKey === key;
                          return (
                            <button
                              key={cit.id || idx}
                              type="button"
                              className={`citation-pill ${isExpanded ? "active" : ""}`}
                              onClick={() => {
                                setExpandedCitationKey(isExpanded ? null : key);
                                handleJumpToCitation(cit);
                              }}
                            >
                              <span>
                                [{cit.index || idx + 1}] {cit.filename}
                                {cit.pageNumber ? ` · Page ${cit.pageNumber}` : ""}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {q.citations.map((cit) => {
                        const key = `${q.messageId || i}-${cit.id}`;
                        if (expandedCitationKey !== key) return null;
                        return (
                          <div className="citation-snippet-box" key={key}>
                            <p>“{cit.snippet}”</p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="query-footer" style={{ marginTop: 12, paddingTop: 10 }}>
                    {!q.isError ? (
                      <span className="query-verified" style={{ fontSize: 11.5 }}>
                        <ShieldCheck size={13} />
                        <span>
                          {q.citedChunkIds.length} source{q.citedChunkIds.length === 1 ? "" : "s"}
                        </span>
                      </span>
                    ) : (
                      <span style={{ fontSize: 11.5, color: "#f87171" }}>Request failed</span>
                    )}

                    <div className="query-footer-actions">
                      {!q.isError && q.messageId && (
                        <div className="feedback-group">
                          <button
                            type="button"
                            className={`feedback-btn ${
                              q.feedbackHelpful === true ? "active-up" : ""
                            }`}
                            onClick={() => handleHelpfulFeedback(q.messageId, true)}
                            aria-label="Helpful answer"
                            title="Helpful"
                          >
                            <ThumbsUp size={12} />
                          </button>
                          <button
                            type="button"
                            className={`feedback-btn ${
                              q.feedbackHelpful === false ? "active-down" : ""
                            }`}
                            onClick={() => handleHelpfulFeedback(q.messageId, false)}
                            aria-label="Report inaccurate answer"
                            title="Report inaccurate answer"
                          >
                            <ThumbsDown size={12} />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        className="query-copy"
                        onClick={() => sendMessage(q.question)}
                        disabled={chatLoading}
                        title="Regenerate answer"
                      >
                        <RotateCcw size={12} />
                        <span>Regenerate</span>
                      </button>
                      {!q.isError && (
                        <button
                          type="button"
                          className="query-copy"
                          onClick={() => handleCopy(q.answer)}
                        >
                          <Copy size={12} />
                          <span>Copy</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {q.messageId && activeFeedbackId === q.messageId && (
                    <form
                      className="feedback-note-form"
                      onSubmit={(e) => handleSubmitNegativeFeedback(e, q.messageId)}
                    >
                      <input
                        placeholder="What was inaccurate? (optional)"
                        value={feedbackNote}
                        onChange={(e) => setFeedbackNote(e.target.value)}
                      />
                      <button type="submit">Submit</button>
                    </form>
                  )}
                </motion.div>
              </div>
            ))}

            {chatLoading && (
              <div className="chat-thinking-card">
                <div className="thinking-beacon">
                  <span />
                  <span />
                  <span />
                </div>
                <p>Synthesizing source-grounded briefing...</p>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Bottom-Docked Message Composer with Stop Generating */}
          <form className="chat-composer" onSubmit={handleAsk}>
            <input
              ref={searchInputRef}
              placeholder="Type a message..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={chatLoading}
            />
            {chatLoading ? (
              <button
                type="button"
                className="composer-stop-btn"
                onClick={stopGenerating}
                aria-label="Stop generating"
                title="Stop generating"
              >
                <Square size={14} />
              </button>
            ) : (
              <button
                type="submit"
                className="composer-send-btn ask-submit"
                disabled={!question.trim()}
                aria-label="Send message"
              >
                <Send size={15} />
              </button>
            )}
          </form>
        </section>
      </div>
    </div>
  );
}
