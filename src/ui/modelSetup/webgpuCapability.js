import { subscribeToWebGPUData } from "../../state/webgpuData.js";
import { openModal } from "../modal/modal.js";

function showWebGPUInfo() {
  openModal({
    title: "About WebGPU",
    html: `
      <p>WebGPU lets websites use your device's graphics processor to run AI models locally. This showcase requires WebGPU to download or load a model.</p>
      <p>If WebGPU is unavailable, try a supported browser, you can find a list of supported browsers at the <a href="https://github.com/gpuweb/gpuweb/wiki/Implementation-Status#implementation-status" target="_blank" rel="noopener noreferrer">GPU for the Web Wiki</a>.</p>
      <p>Check your device's support at <a href="https://webgpureport.org/" target="_blank" rel="noopener noreferrer">WebGPU Report</a>.</p>
    `,
  });
}

export function initWebGPUCapability({ updateDownloadButtonState }) {
  document
    .getElementById("webgpu-info")
    .addEventListener("click", showWebGPUInfo);
  document
    .getElementById("webgpu-download-blocker")
    .addEventListener("click", showWebGPUInfo);

  const status = document.getElementById("webgpu-status");
  const blocker = document.getElementById("webgpu-download-blocker");

  return subscribeToWebGPUData((data) => {
    const { canRun } = data.webgpu;
    status.classList.toggle("is-available", canRun === true);
    status.classList.toggle("is-unavailable", canRun === false);
    status.classList.toggle("is-checking", canRun === null);
    status.textContent =
      canRun === true
        ? "WebGPU available"
        : canRun === false
          ? "WebGPU unavailable"
          : "Checking WebGPU…";
    blocker.hidden = canRun !== false;
    updateDownloadButtonState();
  });
}
