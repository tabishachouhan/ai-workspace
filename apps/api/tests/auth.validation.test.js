import test from "node:test";
import assert from "node:assert/strict";
import { registerSchema, loginSchema } from "../src/modules/auth/auth.validation.js";

test("registerSchema accepts valid name, email, and strong password", () => {
  const result = registerSchema.safeParse({
    name: "Isha",
    email: "isha@example.com",
    password: "Password1",
  });
  assert.equal(result.success, true);
});

test("registerSchema rejects password missing uppercase or number", () => {
  const noUpper = registerSchema.safeParse({
    name: "Isha",
    email: "isha@example.com",
    password: "password1",
  });
  assert.equal(noUpper.success, false);

  const noNumber = registerSchema.safeParse({
    name: "Isha",
    email: "isha@example.com",
    password: "PasswordOnly",
  });
  assert.equal(noNumber.success, false);
});

test("loginSchema requires valid email and non-empty password", () => {
  assert.equal(loginSchema.safeParse({ email: "bad", password: "123" }).success, false);
  assert.equal(loginSchema.safeParse({ email: "a@b.com", password: "" }).success, false);
  assert.equal(loginSchema.safeParse({ email: "a@b.com", password: "secret" }).success, true);
});
