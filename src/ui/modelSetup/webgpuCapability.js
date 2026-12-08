import { subscribeToWebGPUData } from "../../state/webgpuData.js";
import { openModal } from "../modal.js";

function createWebGPUInfoContent() {
  const content = document.createDocumentFragment();
  const explanation = document.createElement("p");
  explanation.textContent =
    "WebGPU lets websites use your device's graphics processor to run AI models locally. This showcase requires WebGPU to download or load a model.";

  const help = document.createElement("p");
  help.append(
    "If WebGPU is unavailable, try a supported browser and update your browser, operating system, and graphics drivers. Check your device's support at ",
  );
  const reportLink = document.createElement("a");
  reportLink.href = "https://webgpureport.org/";
  reportLink.target = "_blank";
  reportLink.rel = "noopener noreferrer";
  reportLink.textContent = "WebGPU Report";
  help.append(reportLink, ".");

  content.append(explanation, help);
  return content;
}

function showWebGPUInfo() {
  openModal({
    title: "About WebGPU",
    content: createWebGPUInfoContent(),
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
