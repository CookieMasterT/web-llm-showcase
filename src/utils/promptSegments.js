// Pure helpers for attributing the engine's recorded prompt segments (see
// web-llm-unlocked's getLastPromptSegments) to conversation messages. Kept
// free of DOM and engine imports so the Node test suite can import this
// module directly.

/**
 * Maps recorded prompt segments onto conversation messages.
 *
 * The engine records one segment per templated prompt element, in prompt
 * order, ending with the assistant reply header the model continues from.
 * Depending on KV-cache reuse a request records either the whole
 * conversation (full prefill) or only the newest user turn plus the reply
 * header (last-round prefill). Walking backwards from the reply header keeps
 * the segments aligned with the messages in both cases: the header belongs
 * to the in-progress assistant message at `assistantIndex`, and every
 * remaining segment pairs with the message directly before it.
 *
 * @param {number} assistantIndex index of the in-progress assistant message
 * @param {Array<{ isReplyHeader: boolean }>} segments recorded segments
 * @returns {{ header: object|null, templateByMessage: Map<number, object> }}
 *   the reply-header segment (if any) and a map of message index to the
 *   segment holding that message's templated tokens
 */
export function matchPromptSegmentsToMessages(assistantIndex, segments) {
  const templateByMessage = new Map();
  let header = null;
  let segIdx = segments.length - 1;
  if (segIdx >= 0 && segments[segIdx]?.isReplyHeader) {
    header = segments[segIdx];
    segIdx--;
  }
  for (let m = assistantIndex - 1; m >= 0 && segIdx >= 0; m--, segIdx--) {
    templateByMessage.set(m, segments[segIdx]);
  }
  return { header, templateByMessage };
}
