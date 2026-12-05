import test from "node:test";
import assert from "node:assert/strict";
import { chunkText, chunkPages } from "../src/modules/documents/chunker.js";

test("chunkText splits long text with overlap and preserves pageNumber", () => {
  const words = Array.from({ length: 650 }, (_, i) => `word${i}`).join(" ");
  const chunks = chunkText(words, 3);

  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].pageNumber, 3);
  assert.equal(chunks[0].chunkIndex, 0);
  assert.equal(chunks[1].chunkIndex, 1);
  assert.equal(chunks[2].chunkIndex, 2);

  const firstEnd = chunks[0].content.split(" ").slice(-50);
  const secondStart = chunks[1].content.split(" ").slice(0, 50);
  assert.deepEqual(firstEnd, secondStart);
});

test("chunkPages preserves per-page numbering across multiple PDF pages", () => {
  const pages = [
    { pageNumber: 1, text: "Alpha beta gamma" },
    { pageNumber: 2, text: "Delta epsilon zeta" },
  ];

  const chunks = chunkPages(pages);
  assert.equal(chunks.length, 2);
  assert.deepEqual(
    chunks.map((c) => ({ chunkIndex: c.chunkIndex, pageNumber: c.pageNumber, content: c.content })),
    [
      { chunkIndex: 0, pageNumber: 1, content: "Alpha beta gamma" },
      { chunkIndex: 1, pageNumber: 2, content: "Delta epsilon zeta" },
    ]
  );
});

test("chunkPages returns empty array for empty or invalid input", () => {
  assert.deepEqual(chunkPages(""), []);
  assert.deepEqual(chunkPages([]), []);
  assert.deepEqual(chunkPages(null), []);
});
