import assert from "node:assert/strict";
import test from "node:test";
import { diffTokenPieces } from "../src/utils/tokenPieces.js";

test("diffTokenPieces splits cumulative decodes into one piece per token", () => {
  const pieces = diffTokenPieces(["How", "How does", "How does attention"]);
  assert.deepEqual(pieces, ["How", " does", " attention"]);
});

test("diffTokenPieces handles a single token", () => {
  assert.deepEqual(diffTokenPieces(["Hello"]), ["Hello"]);
});

test("diffTokenPieces returns an empty list for no tokens", () => {
  assert.deepEqual(diffTokenPieces([]), []);
});

test("diffTokenPieces keeps pieces that add no text (merged bytes)", () => {
  // A multi-byte character split across two tokens can decode to no new
  // text for the first token when decoded cumulatively.
  const pieces = diffTokenPieces(["café", "café", "café!"]);
  assert.deepEqual(pieces, ["café", "", "!"]);
});

test("diffTokenPieces falls back to the single-token decode when a cumulative decode rewrites earlier text", () => {
  const pieces = diffTokenPieces(
    ["abc", "xbc", "xbcdef"],
    (index) => ["abc", "xbc", "def"][index],
  );
  assert.deepEqual(pieces, ["abc", "xbc", "def"]);
});

test("diffTokenPieces uses the cumulative text itself when no fallback is provided", () => {
  const pieces = diffTokenPieces(["abc", "xbc"]);
  assert.deepEqual(pieces, ["abc", "xbc"]);
});

test("diffTokenPieces treats missing cumulative entries as empty text", () => {
  const pieces = diffTokenPieces(["a", undefined, "ab"]);
  assert.deepEqual(pieces, ["a", "", "b"]);
});
