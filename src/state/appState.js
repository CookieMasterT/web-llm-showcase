import { DEFAULT_SYSTEM_PROMPT } from "../config/constants.js";

// The conversation history. User and assistant messages may carry token data
// for the token view: `tokens` (array of { text, logprob, topLogprobs }),
// `tokensModelId` / `tokensSource` ("tokenizer" or "logprobs") describing how
// the tokens were produced, `streaming` while a reply is being generated, and
// `sampling` ({ temperature, topP }) recorded for generated replies.
export const messages = [
  {
    content: DEFAULT_SYSTEM_PROMPT,
    role: "system",
  },
];

export const state = {
  loadedModel: null, // the currently loaded/running model, or null if none loaded
  selectedModel: null, // the currently selected model variant id, or null if none selected
  isDownloading: false, // if a model is being downloaded or loaded
  isPaused: false, // if the model should pause due to the user hitting "PAUSE".
  isStopped: false, // if the model is stopping due to the user hitting "STOP", notably reset before each query.
  isResetting: false, // if the active generation was interrupted to clear the chat.
  isInferring: false, // if the model is currently generating
  completion: null, // the current completion object
  chatView: "chat", // active conversation view: "chat" (markdown), "text" (raw text), or "token" (token chips)
  selectedToken: null, // token selected in the token view: { message, index } or null
  showProbabilities: true, // whether the live probability panel is visible
};
