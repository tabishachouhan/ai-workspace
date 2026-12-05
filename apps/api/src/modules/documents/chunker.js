const CHUNK_SIZE_WORDS = 300;
const CHUNK_OVERLAP_WORDS = 50;

export function chunkText(text, pageNumber = null) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const chunks = [];
  let start = 0;
  let index = 0;

  while (start < words.length) {
    const end = Math.min(start + CHUNK_SIZE_WORDS, words.length);
    const chunkWords = words.slice(start, end);

    chunks.push({
      content: chunkWords.join(" "),
      chunkIndex: index,
      pageNumber,
    });

    index += 1;

    if (end === words.length) break;
    start = end - CHUNK_OVERLAP_WORDS;
  }

  return chunks;
}

export function chunkPages(pagesOrText) {
  if (typeof pagesOrText === "string") {
    return chunkText(pagesOrText, 1);
  }

  if (!Array.isArray(pagesOrText)) {
    return [];
  }

  const allChunks = [];
  let globalIndex = 0;

  for (const page of pagesOrText) {
    const pageChunks = chunkText(page.text, page.pageNumber);
    for (const c of pageChunks) {
      allChunks.push({
        content: c.content,
        chunkIndex: globalIndex++,
        pageNumber: c.pageNumber,
      });
    }
  }

  return allChunks;
}
