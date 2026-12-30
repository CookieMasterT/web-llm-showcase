import { state } from "../../state/appState.js";
import { subscribeToStorageData } from "../../state/storageData.js";
import {
  subscribeToWebGPUData,
  getWebGPUData,
} from "../../state/webgpuData.js";
import { assetUrl } from "../../utils/assetUrl.js";
import { logger } from "../../utils/logger.js";
import { getTaskLabel, modelByVariant, modelSeriesById } from "./shared.js";
import { openStorageOverview } from "./storageOverview.js";
import { showWebGPUDetail } from "./webgpuCapability.js";

function formatBytes(bytes) {
  if (bytes === null || bytes === undefined) return "Unknown";
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${Math.round(bytes / (1024 * 1024))} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${bytes} B`;
}

/* --------------------------------------------------------------------------
 * Sub-view switching
 * ------------------------------------------------------------------------ */

export function showDashboard() {
  document.getElementById("setup-dashboard").classList.remove("hidden");
  document.getElementById("setup-model-select").classList.add("hidden");
  renderDashboard();
}

export function showModelSelect() {
  document.getElementById("setup-dashboard").classList.add("hidden");
  document.getElementById("setup-model-select").classList.remove("hidden");
}

/* --------------------------------------------------------------------------
 * Model widget
 * ------------------------------------------------------------------------ */

function renderModelWidget() {
  const empty = document.getElementById("dashboard-model-empty");
  const content = document.getElementById("dashboard-model-content");
  const downloadSection = document.getElementById("dashboard-download-section");
  const downloadStatus = document.getElementById("download-status");

  const model = state.selectedModel
    ? modelByVariant.get(state.selectedModel)
    : null;

  if (!model) {
    empty.classList.remove("hidden");
    content.classList.add("hidden");
    content.replaceChildren();
    downloadSection.classList.add("hidden");
    downloadStatus.classList.add("hidden");
    return;
  }

  empty.classList.add("hidden");
  content.classList.remove("hidden");
  content.replaceChildren();

  const group = modelSeriesById.get(model.id);
  const info = document.createElement("div");
  info.className = "dashboard-model-info";

  const icon = document.createElement("img");
  icon.src = assetUrl(group?.icon ?? "/icons/cpu.svg");
  icon.alt = "";
  icon.setAttribute("aria-hidden", "true");
  info.append(icon);

  const text = document.createElement("div");
  text.className = "dashboard-model-info-text";
  const name = document.createElement("p");
  name.className = "dashboard-model-name";
  name.textContent = model.name;
  const meta = document.createElement("p");
  meta.className = "dashboard-model-meta";
  meta.textContent = [
    group?.groupName,
    model.creator ?? group?.creator,
    `${model.parameterCount} parameters`,
    getTaskLabel(model.task),
  ]
    .filter(Boolean)
    .join(" · ");
  text.append(name, meta);
  info.append(text);
  content.append(info);

  const isLoaded = state.loadedModel === state.selectedModel;

  const format = document.createElement("p");
  format.className = "dashboard-model-format";
  const variantId = state.selectedModel;
  format.textContent = `Format: ${variantId}`;
  content.append(format);

  const actions = document.createElement("div");
  actions.className = "dashboard-model-actions";

  if (isLoaded) {
    const status = document.createElement("p");
    status.className = "dashboard-widget-detail";
    status.textContent = "Loaded and ready to use.";
    status.style.color = "var(--success-11)";
    content.append(status);

    const chatBtn = document.createElement("cds-button");
    chatBtn.setAttribute("kind", "primary");
    chatBtn.setAttribute("type", "button");
    chatBtn.textContent = "Open chat";
    chatBtn.addEventListener("click", () => {
      document.getElementById("nav-chat").click();
    });
    actions.append(chatBtn);

    const changeBtn = document.createElement("cds-button");
    changeBtn.setAttribute("kind", "secondary");
    changeBtn.setAttribute("type", "button");
    changeBtn.textContent = "Change model";
    changeBtn.addEventListener("click", showModelSelect);
    actions.append(changeBtn);
  } else {
    const changeBtn = document.createElement("cds-button");
    changeBtn.setAttribute("kind", "ghost");
    changeBtn.setAttribute("type", "button");
    changeBtn.textContent = "Change model";
    changeBtn.addEventListener("click", showModelSelect);
    actions.append(changeBtn);
  }

  content.append(actions);

  // Show/hide the download button section. Hidden while downloading or when
  // the model is already loaded.
  if (!isLoaded && !state.isDownloading) {
    downloadSection.classList.remove("hidden");
  } else {
    downloadSection.classList.add("hidden");
  }

  // Hide the download progress when not actively downloading. During download
  // the progress visibility is managed by showModelProgress/clearModelProgress
  // in downloadStep.js.
  if (!state.isDownloading) {
    downloadStatus.classList.add("hidden");
  }
}

/* --------------------------------------------------------------------------
 * Resources widget
 * ------------------------------------------------------------------------ */

function renderResourcesWidget(data) {
  const status = document.getElementById("dashboard-resources-status");
  const bar = document.getElementById("dashboard-resources-bar");
  const fill = bar.querySelector(".dashboard-meter-fill");
  const detail = document.getElementById("dashboard-resources-detail");

  if (data.status === "checking") {
    status.textContent = "Checking storage…";
    bar.classList.add("hidden");
    detail.textContent = "";
    return;
  }

  const { usageBytes, quotaBytes, usagePercent } = data.storage;
  const modelBytes = data.site.modelBytes;
  const modelCount = data.site.downloadedModelCount;

  if (usageBytes === null || quotaBytes === null) {
    status.textContent = "Storage info unavailable";
    bar.classList.add("hidden");
    detail.textContent = "This browser does not expose storage estimates.";
    return;
  }

  const percent = usagePercent ?? 0;
  status.textContent = `${formatBytes(modelBytes ?? 0)} of ${formatBytes(quotaBytes)} used by models`;
  bar.classList.remove("hidden");
  bar.setAttribute("aria-valuenow", String(Math.round(percent)));
  fill.style.width = `${Math.min(100, percent)}%`;
  fill.classList.toggle("is-warning", percent > 80);

  const countText =
    modelCount === null
      ? ""
      : `${modelCount} model${modelCount === 1 ? "" : "s"} downloaded`;
  detail.textContent = [
    countText,
    `${formatBytes(usageBytes)} total origin usage`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/* --------------------------------------------------------------------------
 * WebGPU widget
 * ------------------------------------------------------------------------ */

function renderWebGPUWidget(data) {
  const widget = document.getElementById("dashboard-webgpu-widget");
  const status = document.getElementById("webgpu-status");
  const bar = document.getElementById("webgpu-resource-bar");
  const fill = bar.querySelector(".dashboard-meter-fill");
  const label = document.getElementById("webgpu-resource-label");

  const { canRun } = data.webgpu;
  widget.classList.toggle("is-unavailable", canRun === false);

  if (canRun === null) {
    status.textContent = "Checking WebGPU…";
    bar.classList.add("hidden");
    label.textContent = "";
    return;
  }

  if (canRun === false) {
    status.textContent = "WebGPU unavailable";
    bar.classList.add("hidden");
    label.textContent = "Required to run models in your browser.";
    return;
  }

  status.textContent = "WebGPU available";

  const { deviceMemoryGB, estimatedModelMemoryPercentOfDeviceMemory } =
    data.memory;
  const modelMemoryMB = data.model.estimatedMemoryMB;
  const modelLoaded = data.model.loaded;

  if (modelLoaded && modelMemoryMB !== null && deviceMemoryGB !== null) {
    const percent = estimatedModelMemoryPercentOfDeviceMemory ?? 0;
    bar.classList.remove("hidden");
    bar.setAttribute("aria-valuenow", String(Math.round(percent)));
    fill.style.width = `${Math.min(100, percent)}%`;
    fill.classList.toggle("is-warning", percent > 80);
    label.textContent = `${formatBytes(modelMemoryMB * 1024 * 1024)} of ~${deviceMemoryGB} GB device memory`;
  } else if (deviceMemoryGB !== null) {
    bar.classList.add("hidden");
    label.textContent = `~${deviceMemoryGB} GB device memory available`;
  } else {
    bar.classList.add("hidden");
    label.textContent = "Device memory unknown";
  }
}

/* --------------------------------------------------------------------------
 * Full dashboard render
 * ------------------------------------------------------------------------ */

export function renderDashboard() {
  renderModelWidget();
  renderResourcesWidget(
    window.storageData?.getData() ?? { status: "checking" },
  );
  renderWebGPUWidget(getWebGPUData());
}

/* --------------------------------------------------------------------------
 * Initialization
 * ------------------------------------------------------------------------ */

export function initDashboard({ onDownload }) {
  // Model widget: choose model button → model select screen
  document
    .getElementById("dashboard-choose-model")
    .addEventListener("click", showModelSelect);

  // Download button on the dashboard
  document.getElementById("download").addEventListener("click", onDownload);

  // Resources widget → storage overview modal
  document
    .getElementById("dashboard-resources-widget")
    .addEventListener("click", openStorageOverview);

  // WebGPU widget → detail modal
  document
    .getElementById("dashboard-webgpu-widget")
    .addEventListener("click", showWebGPUDetail);

  // Back button on the model select screen
  document
    .getElementById("model-select-back")
    .addEventListener("click", showDashboard);

  // Live updates
  subscribeToStorageData(renderResourcesWidget);
  subscribeToWebGPUData(renderWebGPUWidget);

  renderDashboard();
  logger.debug("Dashboard initialized.");
}
