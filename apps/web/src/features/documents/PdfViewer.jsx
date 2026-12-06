import { useEffect, useRef, useState, useCallback } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Search,
  Loader2,
  X,
} from "lucide-react";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function normalizeForMatch(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function buildMatchTokens(highlightText) {
  const clean = normalizeForMatch(highlightText);
  if (!clean) return [];
  // Extract meaningful words (>= 4 chars) to reliably highlight across PDF text-layer spans
  const words = clean.split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  return Array.from(new Set(words)).slice(0, 12);
}

export default function PdfViewer({ url, targetPage, highlightText }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const textLayerRef = useRef(null);
  const renderTaskRef = useRef(null);

  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [scale, setScale] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [containerWidth, setContainerWidth] = useState(640);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [docError, setDocError] = useState(null);

  // Search within PDF
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMatches, setSearchMatches] = useState([]);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  // Observe container width for automatic fit-to-width
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => setContainerWidth(el.clientWidth || 640);
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load PDF document when URL changes
  useEffect(() => {
    if (!url) {
      setPdfDoc(null);
      setNumPages(0);
      return;
    }
    let cancelled = false;
    setLoadingDoc(true);
    setDocError(null);

    const loadingTask = pdfjsLib.getDocument({ url, withCredentials: false });
    loadingTask.promise
      .then((doc) => {
        if (cancelled) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        const startPage =
          targetPage && targetPage >= 1 && targetPage <= doc.numPages ? targetPage : 1;
        setPageNumber(startPage);
        setPageInput(String(startPage));
      })
      .catch((err) => {
        if (!cancelled) {
          setDocError(err?.message || "Failed to load PDF");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDoc(false);
      });

    return () => {
      cancelled = true;
      loadingTask.destroy?.();
    };
  }, [url]);

  // Jump to citation targetPage when it changes
  useEffect(() => {
    if (!pdfDoc || !targetPage) return;
    const clamped = Math.max(1, Math.min(numPages || 1, Number(targetPage)));
    setPageNumber(clamped);
    setPageInput(String(clamped));
  }, [targetPage, pdfDoc, numPages]);

  // Render current page canvas + selectable TextLayer + citation/search highlights
  const renderPage = useCallback(async () => {
    if (!pdfDoc || !canvasRef.current || !textLayerRef.current) return;

    if (renderTaskRef.current) {
      try {
        renderTaskRef.current.cancel();
      } catch {
        // ignore cancel error
      }
    }

    const page = await pdfDoc.getPage(pageNumber);
    const unscaledViewport = page.getViewport({ scale: 1 });
    const computedScale = fitWidth
      ? Math.max(0.4, (containerWidth - 36) / unscaledViewport.width)
      : scale;

    if (fitWidth && Math.abs(computedScale - scale) > 0.01) {
      setScale(computedScale);
    }

    const viewport = page.getViewport({ scale: computedScale });
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const outputScale = window.devicePixelRatio || 1;

    canvas.width = Math.floor(viewport.width * outputScale);
    canvas.height = Math.floor(viewport.height * outputScale);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;

    const transform =
      outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null;

    const task = page.render({ canvasContext: ctx, viewport, transform });
    renderTaskRef.current = task;

    try {
      await task.promise;
    } catch (err) {
      if (err?.name === "RenderingCancelledException") return;
    }

    // Render selectable TextLayer
    const textLayerDiv = textLayerRef.current;
    textLayerDiv.innerHTML = "";
    textLayerDiv.style.width = `${Math.floor(viewport.width)}px`;
    textLayerDiv.style.height = `${Math.floor(viewport.height)}px`;
    textLayerDiv.style.setProperty("--scale-factor", String(computedScale));

    const textContent = await page.getTextContent();
    const textLayer = new pdfjsLib.TextLayer({
      textContentSource: textContent,
      container: textLayerDiv,
      viewport,
    });
    await textLayer.render();

    // Highlight cited text or active PDF search query
    const searchNorm = normalizeForMatch(searchQuery);
    const citationTokens =
      highlightText && (!targetPage || Number(targetPage) === pageNumber)
        ? buildMatchTokens(highlightText)
        : [];

    const spans = textLayerDiv.querySelectorAll("span");
    let firstHighlighted = null;

    spans.forEach((span) => {
      const spanText = normalizeForMatch(span.textContent);
      if (!spanText) return;

      if (searchNorm && spanText.includes(searchNorm)) {
        span.classList.add("pdf-search-hit");
        if (!firstHighlighted) firstHighlighted = span;
      } else if (
        citationTokens.length > 0 &&
        citationTokens.some((tok) => spanText.includes(tok))
      ) {
        span.classList.add("pdf-citation-hit");
        if (!firstHighlighted) firstHighlighted = span;
      }
    });

    if (firstHighlighted) {
      firstHighlighted.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [pdfDoc, pageNumber, scale, fitWidth, containerWidth, searchQuery, highlightText, targetPage]);

  useEffect(() => {
    renderPage();
  }, [renderPage]);

  // Search across all PDF pages
  async function handleSearchSubmit(e) {
    e.preventDefault();
    if (!pdfDoc || !searchQuery.trim()) {
      setSearchMatches([]);
      return;
    }
    const q = normalizeForMatch(searchQuery);
    const matches = [];
    for (let p = 1; p <= pdfDoc.numPages; p++) {
      const page = await pdfDoc.getPage(p);
      const tc = await page.getTextContent();
      const pageStr = normalizeForMatch(tc.items.map((it) => it.str).join(" "));
      if (pageStr.includes(q)) {
        matches.push(p);
      }
    }
    setSearchMatches(matches);
    setActiveMatchIdx(0);
    if (matches.length > 0) {
      setPageNumber(matches[0]);
      setPageInput(String(matches[0]));
    }
  }

  function stepSearchMatch(dir) {
    if (searchMatches.length === 0) return;
    const nextIdx = (activeMatchIdx + dir + searchMatches.length) % searchMatches.length;
    setActiveMatchIdx(nextIdx);
    setPageNumber(searchMatches[nextIdx]);
    setPageInput(String(searchMatches[nextIdx]));
  }

  function goToPage(next) {
    if (!numPages) return;
    const clamped = Math.max(1, Math.min(numPages, next));
    setPageNumber(clamped);
    setPageInput(String(clamped));
  }

  return (
    <div className="pdfjs-wrapper">
      {/* Responsive PDF Toolbar */}
      <div className="pdfjs-toolbar">
        <div className="pdfjs-tool-group">
          <button
            type="button"
            className="pdf-tool-btn"
            onClick={() => goToPage(pageNumber - 1)}
            disabled={pageNumber <= 1}
            title="Previous page"
            aria-label="Previous page"
          >
            <ChevronLeft size={14} />
          </button>
          <form
            className="pdf-page-form"
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = parseInt(pageInput, 10);
              if (!Number.isNaN(parsed)) goToPage(parsed);
            }}
          >
            <input
              type="text"
              inputMode="numeric"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              aria-label="Page number"
            />
            <span>/ {numPages || 1}</span>
          </form>
          <button
            type="button"
            className="pdf-tool-btn"
            onClick={() => goToPage(pageNumber + 1)}
            disabled={pageNumber >= numPages}
            title="Next page"
            aria-label="Next page"
          >
            <ChevronRight size={14} />
          </button>
        </div>

        <div className="pdfjs-tool-group">
          <button
            type="button"
            className="pdf-tool-btn"
            onClick={() => {
              setFitWidth(false);
              setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))));
            }}
            title="Zoom out"
            aria-label="Zoom out"
          >
            <ZoomOut size={14} />
          </button>
          <span className="pdf-zoom-label">{Math.round(scale * 100)}%</span>
          <button
            type="button"
            className="pdf-tool-btn"
            onClick={() => {
              setFitWidth(false);
              setScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))));
            }}
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomIn size={14} />
          </button>
          <button
            type="button"
            className={`pdf-tool-btn ${fitWidth ? "active" : ""}`}
            onClick={() => setFitWidth(true)}
            title="Fit to width"
            aria-label="Fit to width"
          >
            <Maximize2 size={13} />
          </button>
          <button
            type="button"
            className={`pdf-tool-btn ${searchOpen ? "active" : ""}`}
            onClick={() => setSearchOpen((v) => !v)}
            title="Search within PDF"
            aria-label="Search within PDF"
          >
            <Search size={13} />
          </button>
        </div>
      </div>

      {searchOpen && (
        <form className="pdfjs-search-bar" onSubmit={handleSearchSubmit}>
          <input
            placeholder="Search text in PDF..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
          />
          <button type="submit" className="pdf-search-go">
            Find
          </button>
          {searchMatches.length > 0 && (
            <div className="pdf-search-nav">
              <span>
                {activeMatchIdx + 1}/{searchMatches.length}
              </span>
              <button type="button" onClick={() => stepSearchMatch(-1)} aria-label="Previous match">
                <ChevronLeft size={13} />
              </button>
              <button type="button" onClick={() => stepSearchMatch(1)} aria-label="Next match">
                <ChevronRight size={13} />
              </button>
            </div>
          )}
          <button
            type="button"
            className="pdf-tool-btn"
            onClick={() => {
              setSearchOpen(false);
              setSearchQuery("");
              setSearchMatches([]);
            }}
            aria-label="Close search"
          >
            <X size={13} />
          </button>
        </form>
      )}

      {/* Canvas + Selectable TextLayer Stage */}
      <div className="pdfjs-stage" ref={containerRef}>
        {loadingDoc && (
          <div className="viewer-placeholder">
            <Loader2 size={24} className="animate-spin" />
            <p>Rendering PDF...</p>
          </div>
        )}
        {docError && (
          <div className="viewer-placeholder">
            <p style={{ color: "#f87171" }}>{docError}</p>
          </div>
        )}
        {!loadingDoc && !docError && pdfDoc && (
          <div className="pdfjs-page-box">
            <canvas ref={canvasRef} className="pdfjs-canvas" />
            <div ref={textLayerRef} className="pdfjs-text-layer" />
          </div>
        )}
      </div>
    </div>
  );
}
