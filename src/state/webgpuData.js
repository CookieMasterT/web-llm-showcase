import * as webllm from "../../web-llm-unlocked/lib/index.js";
import { state } from "./appState.js";

const modelMemoryRequirements = new Map(
  webllm.prebuiltAppConfig.model_list.map((model) => [
    model.model_id,
    model.vram_required_MB,
  ]),
);

let webgpuStatus = "checking";
let webgpuError = null;
let adapterDetails = null;
let initializationPromise = null;

function getDeviceMemoryGB() {
  const deviceMemoryGB = globalThis.navigator?.deviceMemory;
  return Number.isFinite(deviceMemoryGB) && deviceMemoryGB > 0
    ? deviceMemoryGB
    : null;
}

function getAdapterDetails(adapter) {
  const info = adapter.info ?? {};
  return {
    vendor: info.vendor || null,
    architecture: info.architecture || null,
    device: info.device || null,
    description: info.description || null,
    features: [...adapter.features].sort(),
    limits: {
      maxBufferSize: adapter.limits.maxBufferSize,
      maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize,
      maxComputeWorkgroupStorageSize:
        adapter.limits.maxComputeWorkgroupStorageSize,
    },
  };
}

export function getWebGPUData() {
  const modelId = state.loadedModel;
  const estimatedModelMemoryMB = modelId
    ? (modelMemoryRequirements.get(modelId) ?? null)
    : null;
  const deviceMemoryGB = getDeviceMemoryGB();
  const estimatedModelMemoryPercentOfDeviceMemory =
    estimatedModelMemoryMB !== null && deviceMemoryGB !== null
      ? Number(
          ((estimatedModelMemoryMB / (deviceMemoryGB * 1024)) * 100).toFixed(2),
        )
      : null;

  return {
    webgpu: {
      status: webgpuStatus,
      canRun: webgpuStatus === "checking" ? null : webgpuStatus === "available",
      error: webgpuError,
      adapter: adapterDetails,
    },
    model: {
      id: modelId,
      loaded: modelId !== null,
      estimatedMemoryMB: estimatedModelMemoryMB,
    },
    memory: {
      deviceMemoryGB,
      estimatedModelMemoryPercentOfDeviceMemory,
      measurementNote:
        "Free system RAM and actual WebGPU memory usage are not exposed by browsers. Device memory is a coarse total-RAM estimate; model memory is WebLLM's VRAM requirement estimate.",
    },
  };
}

function publishWebGPUData() {
  const snapshot = getWebGPUData();
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("webgpu-data-change", { detail: snapshot }),
    );
  }
  return snapshot;
}

export function subscribeToWebGPUData(callback) {
  if (typeof callback !== "function") {
    throw new TypeError("WebGPU data subscriber must be a function.");
  }
  if (typeof window === "undefined") {
    callback(getWebGPUData());
    return () => {};
  }

  const listener = (event) => callback(event.detail);
  window.addEventListener("webgpu-data-change", listener);
  callback(getWebGPUData());
  return () => window.removeEventListener("webgpu-data-change", listener);
}

export function refreshWebGPUData() {
  return publishWebGPUData();
}

export function initializeWebGPUData() {
  if (initializationPromise) return initializationPromise;

  const gpu = globalThis.navigator?.gpu;
  if (!gpu) {
    webgpuStatus = "unavailable";
    webgpuError = "WebGPU is not available in this browser or context.";
    return Promise.resolve(publishWebGPUData());
  }

  webgpuStatus = "checking";
  webgpuError = null;
  publishWebGPUData();

  initializationPromise = (async () => {
    try {
      const adapter = await gpu.requestAdapter();
      if (!adapter) {
        webgpuStatus = "unavailable";
        webgpuError = "The browser did not provide a WebGPU adapter.";
        return publishWebGPUData();
      }

      const device = await adapter.requestDevice();
      device.destroy();
      adapterDetails = getAdapterDetails(adapter);
      webgpuStatus = "available";
      webgpuError = null;
    } catch (error) {
      webgpuStatus = "unavailable";
      webgpuError =
        error instanceof Error
          ? error.message
          : "WebGPU initialization failed.";
    }

    return publishWebGPUData();
  })();

  return initializationPromise;
}

if (typeof window !== "undefined") {
  window.webgpuData = Object.freeze({
    getData: getWebGPUData,
    subscribe: subscribeToWebGPUData,
  });
}
