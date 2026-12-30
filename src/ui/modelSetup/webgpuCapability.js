import {
  subscribeToWebGPUData,
  getWebGPUData,
} from "../../state/webgpuData.js";
import { openModal } from "../modal/modal.js";
import { assetUrl } from "../../utils/assetUrl.js";

export function showWebGPUInfo() {
  openModal({
    title: "About WebGPU",
    html: `
      <p>WebGPU lets websites use your device's graphics processor (the GPU) to run parallel computing tasks, such as rendering graphics or running AI models locally. This showcase requires WebGPU to download or load a model.</p>
      <p>If WebGPU is unavailable, you might need to switch browsers. WebGPU availability depends on both the browser and the underlying operating system, and it may need to be enabled via a flag or command-line switch.</p>
      <p>You can find a list of supported browsers at the <a href="https://github.com/gpuweb/gpuweb/wiki/Implementation-Status#implementation-status" target="_blank" rel="noopener noreferrer"><img src="${assetUrl("/icons/external-link.svg")}" alt="" aria-hidden="true">GPU for the Web Wiki</a>.</p>
      <p>You may also check your device's support at <a href="https://webgpureport.org/" target="_blank" rel="noopener noreferrer"><img src="${assetUrl("/icons/external-link.svg")}" alt="" aria-hidden="true">WebGPU Report</a>.</p>
    `,
  });
}

function formatBytes(bytes) {
  if (bytes === null || bytes === undefined) return "Unknown";
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${Math.round(bytes / (1024 * 1024))} MB`;
  }
  return `${bytes} B`;
}

/**
 * Opens a detail modal with the full WebGPU data snapshot: adapter info,
 * device memory, and the loaded model's estimated memory usage.
 */
export function showWebGPUDetail() {
  const data = getWebGPUData();
  const { webgpu, model, memory } = data;

  const rows = [];

  // Status
  rows.push([
    "Status",
    webgpu.canRun === true
      ? "Available"
      : webgpu.canRun === false
        ? "Unavailable"
        : "Checking…",
  ]);

  if (webgpu.error) {
    rows.push(["Error", webgpu.error]);
  }

  // Adapter details
  if (webgpu.adapter) {
    const a = webgpu.adapter;
    if (a.vendor) rows.push(["Vendor", a.vendor]);
    if (a.architecture) rows.push(["Architecture", a.architecture]);
    if (a.device) rows.push(["Device", a.device]);
    if (a.description) rows.push(["Description", a.description]);
    rows.push(["Max buffer size", formatBytes(a.limits?.maxBufferSize)]);
    rows.push([
      "Max storage buffer binding",
      formatBytes(a.limits?.maxStorageBufferBindingSize),
    ]);
  }

  // Memory
  if (memory.deviceMemoryGB !== null) {
    rows.push(["Device memory", `~${memory.deviceMemoryGB} GB`]);
  }
  if (model.loaded && model.estimatedMemoryMB !== null) {
    rows.push([
      "Model memory (estimated)",
      formatBytes(model.estimatedMemoryMB * 1024 * 1024),
    ]);
    if (memory.estimatedModelMemoryPercentOfDeviceMemory !== null) {
      rows.push([
        "Share of device memory",
        `${memory.estimatedModelMemoryPercentOfDeviceMemory}%`,
      ]);
    }
  }
  if (model.loaded && model.id) {
    rows.push(["Loaded model", model.id]);
  }

  rows.push(["Note", memory.measurementNote]);

  const dl = rows
    .map(
      ([term, value]) =>
        `<div class="webgpu-detail-row"><dt>${term}</dt><dd>${value ?? "Unknown"}</dd></div>`,
    )
    .join("");

  openModal({
    title: "WebGPU details",
    html: `
      <dl class="webgpu-detail-list">${dl}</dl>
      <p><cds-link id="webgpu-detail-more-info" href="#">About WebGPU</cds-link></p>
    `,
  });

  const moreInfo = document.getElementById("webgpu-detail-more-info");
  if (moreInfo) {
    moreInfo.addEventListener("click", (event) => {
      event.preventDefault();
      showWebGPUInfo();
    });
  }
}

function showWebGPUUnavailableWarning() {
  openModal({
    title: "WebGPU is not available",
    variant: "warning",
    html: `
      <div class="ui-modal-warning-content">
        <svg class="ui-modal-warning-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
          <path d="M12 9v4" />
          <path d="M12 17h.01" />
        </svg>
        <div class="ui-modal-warning-body">
          <p class="ui-modal-text"><strong>Warning:</strong> This browser does not support WebGPU, so you will not be able to run web-side inference inside this browser.</p>
          <p class="ui-modal-text">WebGPU is required to download and run AI models locally on your device.</p>
          <p class="ui-modal-text">Not sure what this means? <cds-link id="webgpu-warning-more-info" href="#">Read more about WebGPU</cds-link></p>
        </div>
      </div>
    `,
  });

  const moreInfoLink = document.getElementById("webgpu-warning-more-info");
  if (moreInfoLink) {
    moreInfoLink.addEventListener("click", (event) => {
      event.preventDefault();
      showWebGPUInfo();
    });
  }
}

/**
 * Shows a warning modal on each page load when WebGPU is unavailable.
 * The warning's "More info" link opens the WebGPU info modal on top of
 * the stack, so closing it returns to the warning.
 */
export function maybeShowWebGPUWarning() {
  let unsubscribe = null;
  let settled = false;
  unsubscribe = subscribeToWebGPUData((data) => {
    if (settled) return;
    const { canRun } = data.webgpu;
    if (canRun === null) return; // Still checking
    settled = true;
    if (unsubscribe) unsubscribe();
    if (canRun === false) {
      showWebGPUUnavailableWarning();
    }
  });
}

/**
 * Wires the WebGPU download blocker button (overlaid on the dashboard
 * download button when WebGPU is unavailable). The dashboard widget itself
 * is updated by dashboard.js via subscribeToWebGPUData.
 */
export function initWebGPUCapability({ updateDownloadButtonState }) {
  document
    .getElementById("webgpu-download-blocker")
    .addEventListener("click", showWebGPUInfo);

  const blocker = document.getElementById("webgpu-download-blocker");

  return subscribeToWebGPUData((data) => {
    const { canRun } = data.webgpu;
    blocker.hidden = canRun !== false;
    updateDownloadButtonState();
  });
}
