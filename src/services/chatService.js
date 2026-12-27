import { engine } from "./webllmEngine.js";
import { state } from "../state/appState.js";
import {
  appendChosenTokenVisual,
  highlightModelEndToken,
  isEndingToken,
  resetModelEndTokenHighlight,
  updateProbabilitiesChart,
} from "../ui/tokenDiagnosticsView.js";
import { logger } from "../utils/logger.js";
import { syncGenerationControls } from "../ui/controls.js";

export async function streamingGenerating(
  messages,
  onUpdate,
  onFinish,
  onError,
  onUsage = () => {},
  onToken = () => {},
) {
  try {
    let curMessage = "";
    let lastSampledToken;
    let lastCollectedTokenText = null;
    resetModelEndTokenHighlight();

    const tempInput = document.getElementById("temp-input");
    const toppInput = document.getElementById("topp-input");
    const temperature = parseFloat(tempInput.value);
    const top_p = parseFloat(toppInput.value);
    logger.debug(
      "Starting generation — messages:",
      messages.length,
      "| temperature:",
      isNaN(temperature) ? 1.0 : temperature,
      "| top_p:",
      isNaN(top_p) ? 1.0 : top_p,
    );

    state.isStopped = false;
    state.isResetting = false;
    state.isInferring = true;

    syncGenerationControls();

    state.completion = await engine.chat.completions.create({
      stream: true,
      messages,
      logprobs: true,
      top_logprobs: 10,
      temperature: isNaN(temperature) ? 1.0 : temperature,
      top_p: isNaN(top_p) ? 1.0 : top_p,
      stream_options: { include_usage: true },
    });

    for await (const chunk of state.completion) {
      if (chunk.usage && !state.isResetting) {
        onUsage(chunk.usage);
      }
      const choice = chunk.choices?.[0];
      if (!choice) continue;

      if (state.isStopped) {
        // Generation stopped: drain remaining chunk(s) without UI rendering
        // so WebLLM's generator can cleanly reach its lock release.
        continue;
      }

      // Check if paused, then wait until unpaused or stopped.
      while (state.isPaused && !state.isStopped) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      if (state.isStopped) {
        continue;
      }

      // Check if the model stopped using its configured stop condition.
      const isNaturallyStopped = choice.finish_reason === "stop";

      // Apply the per-token delay (the slider value is the delay in ms).
      const speedValue = Number.parseInt(
        document.getElementById("speed-slider")?.value ?? "0",
        10,
      );
      const speedDelay = Number.isFinite(speedValue) ? speedValue : 0;
      if (speedDelay > 0 && !state.isStopped && !isNaturallyStopped) {
        await new Promise((resolve) => setTimeout(resolve, speedDelay));
      }

      // Check if paused, this time after the speed delay, as to not let a token slip.
      while (state.isPaused && !state.isStopped) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      if (state.isStopped) {
        continue;
      }

      // append the new content to the current message and update the UI
      let curDelta = choice.delta.content;
      const logprobsObj = choice.logprobs;
      const selectedTokenLogprob = logprobsObj?.content?.[0];
      if (selectedTokenLogprob) {
        lastSampledToken = selectedTokenLogprob.token;
      }

      // Record each generated token with its sampled distribution for the
      // token view. Chunks without logprobs fall back to the text delta.
      const logprobEntries = logprobsObj?.content ?? [];
      for (const entry of logprobEntries) {
        lastCollectedTokenText = entry.token;
        onToken({
          text: entry.token,
          logprob: entry.logprob,
          topLogprobs: entry.top_logprobs ?? null,
        });
      }
      if (logprobEntries.length === 0 && curDelta) {
        lastCollectedTokenText = curDelta;
        onToken({ text: curDelta, logprob: null, topLogprobs: null });
      }

      if (curDelta) {
        curMessage += curDelta;
        appendChosenTokenVisual(curDelta);
      }
      onUpdate(curMessage);

      // The final stop chunk does not include logprobs, so use the sampled token
      // from the preceding generation chunk.
      if (isNaturallyStopped) {
        if (lastSampledToken) {
          appendChosenTokenVisual(lastSampledToken, true);
          highlightModelEndToken(lastSampledToken);
          // Record the end token for the token view unless a generation chunk
          // already delivered it through its logprobs.
          if (
            isEndingToken(lastSampledToken) &&
            lastCollectedTokenText !== lastSampledToken
          ) {
            onToken({
              text: lastSampledToken,
              logprob: null,
              topLogprobs: null,
            });
          }
        } else {
          logger.warn(
            "Generation stopped without a sampled token in logprobs.",
          );
        }
      }

      // Display probabilities. In the token view the side panel shows
      // recorded distributions (managed by tokenView.js) instead of the
      // live chart.
      if (
        state.chatView !== "token" &&
        logprobsObj &&
        logprobsObj.content &&
        logprobsObj.content.length > 0
      ) {
        const topLogprobs = logprobsObj.content[0].top_logprobs;
        if (topLogprobs) {
          updateProbabilitiesChart(
            topLogprobs,
            selectedTokenLogprob?.token || curDelta,
            selectedTokenLogprob,
          );
        }
      }
    }

    let finalMessage = "";
    if (state.isStopped) {
      if (state.isResetting) {
        logger.debug("Generation finished after chat reset.");
      } else {
        logger.debug("Generation finished after stop interruption.");
        finalMessage = curMessage;
      }
    } else {
      finalMessage = await engine.getMessage();
    }

    if (!state.isResetting) {
      onFinish(finalMessage, state.isStopped);
    }
  } catch (err) {
    logger.error("Generation error:", err);
    if (!state.isResetting) {
      onError(err);
    }
  } finally {
    // Reset UI states when finished/stopped/errored
    state.completion = null;
    state.isInferring = false;
    state.isResetting = false;
    state.isPaused = false;
    state.isStopped = false;
    syncGenerationControls();
    const sendButton = document.getElementById("send");
    if (sendButton) {
      sendButton.disabled = state.isDownloading || state.loadedModel === null;
    }
  }
}
