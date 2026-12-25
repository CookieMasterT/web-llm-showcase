import assert from "node:assert/strict";
import test from "node:test";
import { state } from "../src/state/appState.js";
import {
  getWebGPUData,
  initializeWebGPUData,
} from "../src/state/webgpuData.js";

const DEFAULT_MODEL = "SmolLM2-1.7B-Instruct-q4f16_1-MLC";

test("getWebGPUData reports no model memory estimate when no model is loaded", () => {
  const previousModel = state.loadedModel;
  state.loadedModel = null;

  try {
    const data = getWebGPUData();
    assert.equal(data.model.loaded, false);
    assert.equal(data.model.id, null);
    assert.equal(data.model.estimatedMemoryMB, null);
    assert.equal(data.memory.estimatedModelMemoryPercentOfDeviceMemory, null);
  } finally {
    state.loadedModel = previousModel;
  }
});

test("getWebGPUData exposes the catalog memory estimate for the loaded model", () => {
  const previousModel = state.loadedModel;
  state.loadedModel = DEFAULT_MODEL;

  try {
    const data = getWebGPUData();
    assert.equal(data.model.loaded, true);
    assert.equal(data.model.id, DEFAULT_MODEL);
    assert.ok(data.model.estimatedMemoryMB > 0);
    assert.match(data.memory.measurementNote, /not exposed by browsers/);
  } finally {
    state.loadedModel = previousModel;
  }
});

test("initializeWebGPUData confirms device creation and reports adapter details", async () => {
  const previousNavigator = Object.getOwnPropertyDescriptor(
    globalThis,
    "navigator",
  );
  const previousModel = state.loadedModel;
  let deviceDestroyed = false;
  const adapter = {
    info: { vendor: "Example GPU", architecture: "example-arch" },
    features: new Set(["feature-b", "feature-a"]),
    limits: {
      maxBufferSize: 1024,
      maxStorageBufferBindingSize: 512,
      maxComputeWorkgroupStorageSize: 256,
    },
    async requestDevice() {
      return {
        destroy() {
          deviceDestroyed = true;
        },
      };
    },
  };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      deviceMemory: 8,
      gpu: {
        async requestAdapter() {
          return adapter;
        },
      },
    },
  });
  state.loadedModel = DEFAULT_MODEL;

  try {
    const data = await initializeWebGPUData();
    assert.equal(data.webgpu.canRun, true);
    assert.equal(data.webgpu.adapter.vendor, "Example GPU");
    assert.deepEqual(data.webgpu.adapter.features, ["feature-a", "feature-b"]);
    assert.equal(data.memory.deviceMemoryGB, 8);
    assert.ok(data.memory.estimatedModelMemoryPercentOfDeviceMemory > 0);
    assert.equal(deviceDestroyed, true);
  } finally {
    state.loadedModel = previousModel;
    if (previousNavigator) {
      Object.defineProperty(globalThis, "navigator", previousNavigator);
    } else {
      delete globalThis.navigator;
    }
  }
});
