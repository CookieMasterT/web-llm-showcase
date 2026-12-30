import { state } from "../../state/appState.js";
import { logger } from "../../utils/logger.js";
import { availableModels } from "../../services/webllmEngine.js";
import {
  initDownloadStep,
  showModelDetails,
  updateDownloadButtonState,
  startDownload,
} from "./downloadStep.js";
import { initModelCatalog, renderModelCatalog } from "./modelCatalog.js";
import { setupViewState } from "./shared.js";
import { initWebGPUCapability } from "./webgpuCapability.js";
import { initDashboard, renderDashboard } from "./dashboard.js";

function onSelectModel(model) {
  showModelDetails(model, {
    focusDetails: true,
    updateDownloadButtonState,
  });
}

function refreshModelChoiceViews() {
  renderModelCatalog(onSelectModel);
  if (setupViewState.currentModel) {
    const selectedVariant = document.getElementById("model-selection").value;
    if (setupViewState.currentModel.variants.includes(selectedVariant)) {
      state.selectedModel = selectedVariant;
    }
    showModelDetails(setupViewState.currentModel);
    const select = document.getElementById("model-selection");
    if (setupViewState.currentModel.variants.includes(selectedVariant)) {
      select.value = selectedVariant;
      state.selectedModel = selectedVariant;
    }
    updateDownloadButtonState();
  }
  renderDashboard();
}

export function initModelSetup() {
  initModelCatalog(onSelectModel);
  initWebGPUCapability({ updateDownloadButtonState });
  initDownloadStep({
    refreshModelChoiceViews,
  });
  initDashboard({
    onDownload: () => startDownload(refreshModelChoiceViews),
  });
  logger.debug(
    "Model setup initialized. Available models:",
    availableModels.length,
  );
}

export { updateDownloadButtonState };
