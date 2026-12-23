import { engine } from "./webllmEngine.js";
import { state } from "../state/appState.js";
import {
  appendChosenTokenVisual,
  highlightModelEndToken,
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
) {
  try {
    let curMessage = "";
    let lastSampledToken;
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

      // Apply speed delay (slider value represents delay in ms)
      const speedValue = Number.parseInt(
        document.getElementById("speed-slider")?.value ?? "1000",
        10,
      );
      const speedDelay =
        1000 - (Number.isFinite(speedValue) ? speedValue : 1000);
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
        } else {
          logger.warn(
            "Generation stopped without a sampled token in logprobs.",
          );
        }
      }

      // Display probabilities
      if (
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
