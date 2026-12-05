import test from "node:test";
import assert from "node:assert/strict";
import { askQuestionSchema, feedbackSchema } from "../src/modules/chat/chat.validation.js";

test("askQuestionSchema validates question and optional UUID sessionId", () => {
  assert.equal(askQuestionSchema.safeParse({ question: "Summary?" }).success, true);
  assert.equal(askQuestionSchema.safeParse({ question: "" }).success, false);
  assert.equal(
    askQuestionSchema.safeParse({ question: "Summary?", sessionId: "not-a-uuid" }).success,
    false
  );
  assert.equal(
    askQuestionSchema.safeParse({
      question: "Summary?",
      sessionId: "550e8400-e29b-41d4-a716-446655440000",
    }).success,
    true
  );
});

test("feedbackSchema validates boolean helpful and optional note", () => {
  assert.equal(feedbackSchema.safeParse({ helpful: true }).success, true);
  assert.equal(
    feedbackSchema.safeParse({ helpful: false, note: "Wrong page number" }).success,
    true
  );
  assert.equal(feedbackSchema.safeParse({ helpful: "yes" }).success, false);
});
