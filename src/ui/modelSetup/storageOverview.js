import { getStorageData, refreshStorageData } from "../../state/storageData.js";
import { deleteModelAllInfoInCache } from "../../services/webllmEngine.js";
import { state } from "../../state/appState.js";
import { openModal } from "../modal/modal.js";
import { showNotification } from "../notification/notification.js";
import { logger } from "../../utils/logger.js";
import { reportError } from "../../utils/errorHandler.js";
import { modelByVariant, cachedVariants } from "./shared.js";

function formatBytes(bytes) {
  if (bytes === null || bytes === undefined) return "Unknown size";
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${Math.round(bytes / (1024 * 1024))} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${bytes} B`;
}

function getModelDisplayName(modelId) {
  const model = modelByVariant.get(modelId);
  return model?.name ?? modelId;
}

async function handleDeleteModel(modelId, bodyEl) {
  if (state.loadedModel === modelId) {
    showNotification({
      type: "warning",
      title: "Model is loaded",
      message:
        "This model is currently loaded and cannot be deleted. Load a different model first.",
    });
    return;
  }

  try {
    await deleteModelAllInfoInCache(modelId);
    cachedVariants.delete(modelId);
    logger.info("Deleted model from cache:", modelId);
    showNotification({
      type: "success",
      title: "Model deleted",
      message: `${getModelDisplayName(modelId)} was removed from browser storage.`,
    });
    await refreshStorageData();
    renderBody(bodyEl);
  } catch (error) {
    logger.error("Failed to delete model from cache:", error);
    reportError(error, "Could not delete model from storage");
  }
}

function renderBody(bodyEl) {
  const data = getStorageData();
  bodyEl.replaceChildren();

  const { usageBytes, quotaBytes } = data.storage;
  const modelBytesById = data.site.modelBytesById ?? {};
  const downloadedIds = data.site.downloadedModelIds ?? [];

  // Summary line
  const summary = document.createElement("p");
  summary.className = "storage-overview-total";
  if (usageBytes !== null && quotaBytes !== null) {
    summary.textContent = `${formatBytes(usageBytes)} of ${formatBytes(quotaBytes)} browser storage used.`;
  } else {
    summary.textContent = "Storage estimates are unavailable in this browser.";
  }
  bodyEl.append(summary);

  // Per-model list
  const entries = Object.entries(modelBytesById).filter(
    ([, bytes]) => bytes > 0,
  );

  if (entries.length === 0) {
    const empty = document.createElement("p");
    empty.className = "storage-overview-empty";
    empty.textContent =
      downloadedIds.length === 0
        ? "No models downloaded yet. Choose a model from the dashboard to get started."
        : "Model sizes could not be measured. Your browser may not expose cache entry sizes.";
    bodyEl.append(empty);
    return;
  }

  entries.sort((a, b) => b[1] - a[1]);

  const list = document.createElement("ul");
  list.className = "storage-overview-list";

  for (const [modelId, bytes] of entries) {
    const item = document.createElement("li");
    item.className = "storage-overview-item";

    const info = document.createElement("div");
    info.className = "storage-overview-item-info";
    const name = document.createElement("span");
    name.className = "storage-overview-item-name";
    name.textContent = getModelDisplayName(modelId);
    const size = document.createElement("span");
    size.className = "storage-overview-item-size";
    size.textContent = formatBytes(bytes);
    info.append(name, size);

    const deleteBtn = document.createElement("cds-button");
    deleteBtn.setAttribute("kind", "danger--ghost");
    deleteBtn.setAttribute("size", "sm");
    deleteBtn.setAttribute("type", "button");
    deleteBtn.textContent = "Delete";
    deleteBtn.setAttribute(
      "aria-label",
      `Delete ${getModelDisplayName(modelId)} from storage`,
    );
    if (state.loadedModel === modelId) {
      deleteBtn.disabled = true;
    }
    deleteBtn.addEventListener("click", () =>
      handleDeleteModel(modelId, bodyEl),
    );

    item.append(info, deleteBtn);
    list.append(item);
  }

  bodyEl.append(list);
}

export function openStorageOverview() {
  const { close } = openModal({
    title: "Storage overview",
    html: "<p>Loading storage data…</p>",
  });

  // Find the body of the modal we just opened (it is the last .ui-modal).
  const modals = document.querySelectorAll(".ui-modal");
  const dialogEl = modals[modals.length - 1];
  const bodyEl = dialogEl?.querySelector(".ui-modal-body");
  if (!bodyEl) return;

  renderBody(bodyEl);

  // Refresh to get the latest numbers, then re-render.
  refreshStorageData().then(() => {
    if (dialogEl.isConnected) renderBody(bodyEl);
  });

  return { close };
}
