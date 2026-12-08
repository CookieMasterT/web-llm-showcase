import assert from "node:assert/strict";
import test from "node:test";
import { collectStorageData } from "../src/state/storageData.js";

test("collectStorageData reports quota, downloaded models, and model cache bytes", async () => {
  const cachedRequests = [
    { url: "https://models.example/first/tensor-cache.json" },
    { url: "https://models.example/second/tensor-cache.json" },
    { url: "https://other.example/site-data.json" },
  ];
  const data = await collectStorageData({
    storage: {
      async estimate() {
        return {
          usage: 1200,
          quota: 2000,
          usageDetails: { caches: 1100 },
        };
      },
      async persisted() {
        return true;
      },
    },
    cacheStorage: {
      async open(name) {
        assert.equal(name, "webllm/model");
        return {
          async keys() {
            return cachedRequests;
          },
          async match(request) {
            return {
              headers: new Headers({
                "content-length": request.url.includes("/first/")
                  ? "500"
                  : "200",
              }),
            };
          },
        };
      },
    },
    models: ["first", "second"],
    modelUrls: new Map([
      ["first", "https://models.example/first"],
      ["second", "https://models.example/second"],
    ]),
    hasModel: async (modelId) => modelId === "first",
  });

  assert.equal(data.status, "available");
  assert.equal(data.storage.usageBytes, 1200);
  assert.equal(data.storage.quotaBytes, 2000);
  assert.equal(data.storage.availableBytes, 800);
  assert.equal(data.storage.usagePercent, 60);
  assert.equal(data.storage.persisted, true);
  assert.deepEqual(data.storage.usageDetails, { caches: 1100 });
  assert.equal(data.site.downloadedModelCount, 1);
  assert.deepEqual(data.site.downloadedModelIds, ["first"]);
  assert.equal(data.site.modelBytes, 700);
  assert.equal(data.site.otherWebLLMShowcaseDataBytes, 500);
});

test("collectStorageData marks model sizes unknown when cache entries lack Content-Length", async () => {
  const data = await collectStorageData({
    storage: {
      async estimate() {
        return { usage: 1000, quota: 4000 };
      },
    },
    cacheStorage: {
      async open() {
        return {
          async keys() {
            return [{ url: "https://models.example/first/tensor-cache.json" }];
          },
          async match() {
            return { headers: new Headers() };
          },
        };
      },
    },
    models: ["first"],
    modelUrls: new Map([["first", "https://models.example/first"]]),
    hasModel: async () => true,
  });

  assert.equal(data.site.downloadedModelCount, 1);
  assert.equal(data.site.modelBytes, null);
  assert.equal(data.site.modelBytesMeasured, false);
  assert.equal(data.site.otherWebLLMShowcaseDataBytes, null);
  assert.equal(data.status, "partial");
});
