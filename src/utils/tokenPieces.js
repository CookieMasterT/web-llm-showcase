// Pure helpers for splitting text into per-token pieces from cumulative
// decoder output. Kept free of DOM and engine imports so the Node test suite
// can import this module directly.

/**
 * Splits cumulative decode results into one piece per token.
 *
 * `cumulativeDecodes[i]` is the text obtained by decoding token IDs
 * `0..i` together. Because byte-level tokenizers can merge bytes across
 * token boundaries, decoding each ID in isolation can produce different
 * text than decoding in context, so each piece is derived as the difference
 * between two consecutive cumulative decodes.
 *
 * @param {string[]} cumulativeDecodes cumulative decoded text per prefix length
 * @param {(index: number) => string} [fallbackPiece] optional decoder for a
 *   single token ID, used when a cumulative decode does not extend the
 *   previous one (e.g. detokenizer cleanup rewrote earlier text)
 * @returns {string[]} one text piece per token
 */
export function diffTokenPieces(cumulativeDecodes, fallbackPiece) {
  const pieces = [];
  let previous = "";
  for (let index = 0; index < cumulativeDecodes.length; index++) {
    const current = cumulativeDecodes[index];
    if (typeof current !== "string") {
      // A missing decode contributes no text and must not break the chain.
      pieces.push("");
      continue;
    }
    let piece;
    if (current.startsWith(previous)) {
      piece = current.slice(previous.length);
    } else if (typeof fallbackPiece === "function") {
      piece = fallbackPiece(index);
    } else {
      piece = current;
    }
    pieces.push(piece);
    previous = current;
  }
  return pieces;
}
