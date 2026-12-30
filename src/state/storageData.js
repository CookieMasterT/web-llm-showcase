import {
  availableModelCardUrls,
  availableModels,
  cacheBackend,
  hasModelInCache,
} from "../services/webllmEngine.js";

const MODEL_CACHE_NAME = "webllm/model";
const MODEL_CHECK_CONCURRENCY = 8;

let snapshot = {
  status: "checking",
  browser: null,
  storage: {
    usageBytes: null,
    quotaBytes: null,
    availableBytes: null,
    usagePercent: null,
    usageDetails: null,
    estimateSupported: false,
    persisted: null,
    persistenceSupported: false,
  },
  site: {
    downloadedModelCount: null,
    downloadedModelIds: [],
    modelBytes: null,
    modelBytesById: {},
    otherWebLLMShowcaseDataBytes: null,
    modelBytesMeasured: false,
  },
  notes: [],
  errors: [],
};
let refreshPromise = null;
let refreshRequested = false;

function getBrowserName() {
  const brands = globalThis.navigator?.userAgentData?.brands;
  const chromiumBrand = brands?.find(({ brand }) =>
    /^(Microsoft Edge|Google Chrome|Chromium)$/i.test(brand),
  );
  if (chromiumBrand) return chromiumBrand.brand;

  const userAgent = globalThis.navigator?.userAgent ?? "";
  if (/Firefox\//i.test(userAgent)) return "Firefox";
  if (/Edg\//i.test(userAgent)) return "Microsoft Edge";
  if (/Chrome\//i.test(userAgent)) return "Chrome";
  if (/Safari\//i.test(userAgent)) return "Safari";
  return null;
}

function getModelIdForCacheUrl(url, modelUrls) {
  for (const [modelId, modelUrl] of modelUrls) {
    const baseUrl = `${modelUrl.replace(/\/+$/, "")}/`;
    if (url.startsWith(baseUrl)) return modelId;
  }
  return null;
}

async function getCachedModelBytes(cacheStorage, modelUrls) {
  const cache = await cacheStorage.open(MODEL_CACHE_NAME);
  const keys = await cache.keys();
  let totalBytes = 0;
  let complete = true;
  const perModelBytes = new Map();

  for (const request of keys) {
    const modelId = getModelIdForCacheUrl(request.url, modelUrls);
    if (!modelId) continue;
    const response = await cache.match(request);
    const contentLength = response?.headers.get("content-length");
    if (contentLength === null || !/^\d+$/.test(contentLength)) {
      complete = false;
      continue;
    }
    const bytes = Number(contentLength);
    totalBytes += bytes;
    perModelBytes.set(modelId, (perModelBytes.get(modelId) ?? 0) + bytes);
  }

  return complete ? { totalBytes, perModelBytes } : null;
}

async function getDownloadedModels(models, hasModel) {
  const downloadedModelIds = [];
  const errors = [];

  for (let index = 0; index < models.length; index += MODEL_CHECK_CONCURRENCY) {
    const batch = models.slice(index, index + MODEL_CHECK_CONCURRENCY);
    const results = await Promise.allSettled(
      batch.map((modelId) => Promise.resolve().then(() => hasModel(modelId))),
    );
    results.forEach((result, offset) => {
      if (result.status === "fulfilled") {
        if (result.value) downloadedModelIds.push(batch[offset]);
      } else {
        errors.push(result.reason);
      }
    });
  }

  return {
    downloadedModelIds,
    downloadedModelCount:
      errors.length === 0 ? downloadedModelIds.length : null,
    errors,
  };
}

export async function collectStorageData({
  storage = globalThis.navigator?.storage,
  cacheStorage = globalThis.caches,
  models = availableModels,
  modelUrls = availableModelCardUrls,
  modelCacheBackend = cacheBackend,
  hasModel = hasModelInCache,
} = {}) {
  const errors = [];
  const next = {
    status: "partial",
    browser: getBrowserName(),
    storage: {
      usageBytes: null,
      quotaBytes: null,
      availableBytes: null,
      usagePercent: null,
      usageDetails: null,
      estimateSupported: typeof storage?.estimate === "function",
      persisted: null,
      persistenceSupported: typeof storage?.persisted === "function",
    },
    site: {
      downloadedModelCount: null,
      downloadedModelIds: [],
      modelBytes: null,
      modelBytesById: {},
      otherWebLLMShowcaseDataBytes: null,
      modelBytesMeasured: false,
    },
    notes: [
      "Storage usage and quota are browser-reported estimates; no browser-specific quota guesses are used.",
      "Origin usage may include other applications on the same origin. Other data is the origin usage minus identified WebLLM model cache bytes.",
    ],
    errors,
  };

  const estimatePromise =
    typeof storage?.estimate === "function"
      ? Promise.resolve()
          .then(() => storage.estimate())
          .catch((error) => {
            errors.push(`Storage estimate failed: ${error.message ?? error}`);
            return null;
          })
      : Promise.resolve(null);
  const persistedPromise =
    typeof storage?.persisted === "function"
      ? Promise.resolve()
          .then(() => storage.persisted())
          .catch((error) => {
            errors.push(`Persistence status failed: ${error.message ?? error}`);
            return null;
          })
      : Promise.resolve(null);
  const downloadedModelsPromise = getDownloadedModels(models, hasModel);
  const modelBytesPromise =
    modelCacheBackend === "cache" && cacheStorage
      ? getCachedModelBytes(cacheStorage, modelUrls).catch((error) => {
          errors.push(
            `Model cache measurement failed: ${error.message ?? error}`,
          );
          return null;
        })
      : Promise.resolve(null);

  const [estimate, persisted, downloadedModels, modelBytesResult] =
    await Promise.all([
      estimatePromise,
      persistedPromise,
      downloadedModelsPromise,
      modelBytesPromise,
    ]);

  if (estimate) {
    next.storage.usageBytes = Number.isFinite(estimate.usage)
      ? estimate.usage
      : null;
    next.storage.quotaBytes = Number.isFinite(estimate.quota)
      ? estimate.quota
      : null;
    if (next.storage.usageBytes !== null && next.storage.quotaBytes !== null) {
      next.storage.availableBytes = Math.max(
        0,
        next.storage.quotaBytes - next.storage.usageBytes,
      );
      next.storage.usagePercent =
        next.storage.quotaBytes > 0
          ? Number(
              (
                (next.storage.usageBytes / next.storage.quotaBytes) *
                100
              ).toFixed(2),
            )
          : null;
    }
    next.storage.usageDetails = estimate.usageDetails ?? null;
  }
  next.storage.persisted = persisted;
  if (!next.storage.estimateSupported) {
    next.notes.push(
      "This browser does not expose StorageManager.estimate(); quota and usage are unknown rather than inferred from a browser-specific heuristic.",
    );
  }
  next.site.downloadedModelIds = downloadedModels.downloadedModelIds;
  next.site.downloadedModelCount = downloadedModels.downloadedModelCount;
  next.site.modelBytes = modelBytesResult?.totalBytes ?? null;
  next.site.modelBytesById = modelBytesResult
    ? Object.fromEntries(modelBytesResult.perModelBytes)
    : {};
  next.site.modelBytesMeasured = modelBytesResult !== null;
  next.site.otherWebLLMShowcaseDataBytes =
    next.storage.usageBytes !== null && next.site.modelBytes !== null
      ? Math.max(0, next.storage.usageBytes - next.site.modelBytes)
      : null;
  if (!next.site.modelBytesMeasured) {
    next.notes.push(
      modelCacheBackend === "cache"
        ? "Model cache bytes are unavailable because the Cache API is unsupported or cached entries do not expose Content-Length."
        : `Model cache byte measurement is not implemented for the ${modelCacheBackend} backend.`,
    );
  }
  errors.push(
    ...downloadedModels.errors.map(
      (error) => `Downloaded model check failed: ${error.message ?? error}`,
    ),
  );

  next.status =
    next.storage.estimateSupported &&
    next.storage.usageBytes !== null &&
    next.storage.quotaBytes !== null &&
    next.site.downloadedModelCount !== null &&
    (modelCacheBackend !== "cache" || next.site.modelBytesMeasured)
      ? "available"
      : "partial";
  return next;
}

export function getStorageData() {
  return {
    ...snapshot,
    storage: {
      ...snapshot.storage,
      usageDetails: snapshot.storage.usageDetails
        ? { ...snapshot.storage.usageDetails }
        : null,
    },
    site: {
      ...snapshot.site,
      downloadedModelIds: [...snapshot.site.downloadedModelIds],
      modelBytesById: { ...snapshot.site.modelBytesById },
    },
    notes: [...snapshot.notes],
    errors: [...snapshot.errors],
  };
}

function publishStorageData(data) {
  snapshot = data;
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("storage-data-change", { detail: getStorageData() }),
    );
  }
  return getStorageData();
}

export function subscribeToStorageData(callback) {
  if (typeof callback !== "function") {
    throw new TypeError("Storage data subscriber must be a function.");
  }
  if (typeof window === "undefined") {
    callback(getStorageData());
    return () => {};
  }

  const listener = (event) => callback(event.detail);
  window.addEventListener("storage-data-change", listener);
  callback(getStorageData());
  return () => window.removeEventListener("storage-data-change", listener);
}

export function refreshStorageData() {
  if (refreshPromise) {
    refreshRequested = true;
    return refreshPromise;
  }

  refreshPromise = (async () => {
    let data;
    do {
      refreshRequested = false;
      data = await collectStorageData();
      publishStorageData(data);
    } while (refreshRequested);
    return getStorageData();
  })().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

export function initializeStorageData() {
  return refreshStorageData();
}

if (typeof window !== "undefined") {
  window.storageData = Object.freeze({
    getData: getStorageData,
    refresh: refreshStorageData,
    subscribe: subscribeToStorageData,
  });
}
