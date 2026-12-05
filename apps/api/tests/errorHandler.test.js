import test from "node:test";
import assert from "node:assert/strict";
import { errorHandler } from "../src/middleware/errorHandler.js";

function createMockRes() {
  const res = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

test("errorHandler exposes 4xx operational errors", () => {
  const err = new Error("Project not found");
  err.statusCode = 404;
  const res = createMockRes();

  errorHandler(err, {}, res, () => {});
  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.body, { error: "Project not found" });
});

test("errorHandler masks 500 internal error messages", () => {
  const origError = console.error;
  console.error = () => {};
  try {
    const err = new Error("Sensitive DB string leaked");
    const res = createMockRes();

    errorHandler(err, {}, res, () => {});
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.body, { error: "Internal server error" });
  } finally {
    console.error = origError;
  }
});
