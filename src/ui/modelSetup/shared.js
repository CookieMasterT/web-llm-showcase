import { state } from "../../state/appState.js";
import modelData from "../../models/model_data.json";
import { availableModels } from "../../services/webllmEngine.js";
import { logger } from "../../utils/logger.js";

const RECENT_MODELS_COOKIE = "webllm-recent-models";
const MAX_RECENT_MODELS = 5;
const availableModelSet = new Set(availableModels);
const recommendedModelIds = new Set(modelData.recommended_models);
const blacklistedModelIds = new Set(modelData.blacklisted_models ?? []);
const recentModels = readRecentModels();
export const cachedVariants = new Set();
export const setupCacheState = { status: "checking" };

export const setupViewState = {
  currentModel: null,
};

function isBlacklistedModel(model) {
  return (
    blacklistedModelIds.has(model.id) ||
    model.variants.some((variant) => blacklistedModelIds.has(variant))
  );
}

function getCatalogModels() {
  const series = modelData.series.map((entry) => ({
    ...entry,
    models: entry.models
      .map((model) => ({
        ...model,
        variants: model.variants.filter((variant) =>
          availableModelSet.has(variant),
        ),
      }))
      .filter((model) => model.variants.length > 0),
  }));
  const otherModels = modelData.other.models
    .map((model) => ({
      ...model,
      variants: model.variants.filter((variant) =>
        availableModelSet.has(variant),
      ),
    }))
    .filter((model) => model.variants.length > 0);
  // Computed before blacklisting so blacklisted models are not re-added
  // below as uncatalogued models.
  const documentedVariants = new Set(
    [...series.flatMap(({ models }) => models), ...otherModels].flatMap(
      ({ variants }) => variants,
    ),
  );

  for (const modelId of availableModels) {
    if (documentedVariants.has(modelId)) continue;
    if (blacklistedModelIds.has(modelId)) continue;
    otherModels.push({
      id: `uncatalogued-${modelId}`,
      name: modelId,
      creator: "Not documented",
      description:
        "This model is available in WebLLM but does not yet have catalog metadata.",
      parameterCount:
        modelId.match(/(?:^|-)(\d+(?:\.\d+)?[BM])(?:-|$)/i)?.[1] ??
        "Not specified",
      task: "unknown",
      // Undocumented models have no catalog metadata, so no model card
      // link is shown for them.
      modelCardUrl: null,
      variants: [modelId],
    });
  }

  return {
    series: series
      .map((entry) => ({
        ...entry,
        models: entry.models.filter((model) => !isBlacklistedModel(model)),
      }))
      .filter((entry) => entry.models.length > 0),
    other: {
      ...modelData.other,
      models: otherModels.filter((model) => !isBlacklistedModel(model)),
    },
  };
}

export const catalog = getCatalogModels();
export const allModelGroups = [
  ...catalog.series.map((series) => ({
    ...series,
    groupId: series.id,
    groupName: series.name,
  })),
  {
    ...catalog.other,
    groupId: catalog.other.id,
    groupName: catalog.other.name,
  },
].filter((group) => group.models.length > 0);
export const modelSeriesById = new Map();
export const modelById = new Map();
export const modelByVariant = new Map();

for (const group of allModelGroups) {
  for (const model of group.models) {
    modelSeriesById.set(model.id, group);
    modelById.set(model.id, model);
    for (const variant of model.variants) {
      modelByVariant.set(variant, model);
    }
  }
}

function readRecentModels() {
  const cookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(`${RECENT_MODELS_COOKIE}=`));
  if (!cookie) return [];

  try {
    const stored = JSON.parse(
      decodeURIComponent(cookie.slice(RECENT_MODELS_COOKIE.length + 1)),
    );
    if (!Array.isArray(stored)) {
      throw new TypeError("Recent model cookie must contain a list.");
    }
    return stored
      .filter(
        (entry) =>
          typeof entry.modelId === "string" &&
          typeof entry.variantId === "string" &&
          availableModelSet.has(entry.variantId),
      )
      .slice(0, MAX_RECENT_MODELS);
  } catch (error) {
    logger.warn("Could not read recently used models from the cookie:", error);
    return [];
  }
}

export function saveRecentModel(model, variantId) {
  const updated = [
    { modelId: model.id, variantId, usedAt: Date.now() },
    ...recentModels.filter(
      (entry) => entry.modelId !== model.id && entry.variantId !== variantId,
    ),
  ].slice(0, MAX_RECENT_MODELS);

  recentModels.splice(0, recentModels.length, ...updated);
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${RECENT_MODELS_COOKIE}=${encodeURIComponent(
    JSON.stringify(recentModels),
  )}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

export function getRecentModels() {
  return recentModels;
}

export function isModelRecent(model) {
  return recentModels.some(
    ({ modelId, variantId }) =>
      modelId === model.id || model.variants.includes(variantId),
  );
}

export function isVariantRecent(variantId) {
  return recentModels.some((entry) => entry.variantId === variantId);
}

export function isModelCached(model) {
  return model.variants.some((variant) => cachedVariants.has(variant));
}

export function isModelLoaded(model) {
  return model.variants.includes(state.loadedModel);
}

export function getModelStatus(model) {
  if (isModelLoaded(model)) {
    return { label: "Loaded", icon: "/icons/circle-check.svg", type: "loaded" };
  }
  if (isModelCached(model)) {
    return {
      label: "Downloaded",
      icon: "/icons/hard-drive.svg",
      type: "cached",
    };
  }
  if (isModelRecent(model)) {
    return {
      label: "Recently used",
      icon: "/icons/clock-3.svg",
      type: "recent",
    };
  }
  if (recommendedModelIds.has(model.id)) {
    return {
      label: "Recommended",
      icon: "/icons/sparkles.svg",
      type: "recommended",
    };
  }
  return null;
}

export function appendModelStatus(container, model) {
  const status = getModelStatus(model);
  if (!status) return;

  const indicator = document.createElement("span");
  indicator.className = `model-status model-status-${status.type}`;
  const icon = document.createElement("img");
  icon.src = status.icon;
  icon.alt = "";
  icon.setAttribute("aria-hidden", "true");
  const label = document.createElement("span");
  label.textContent = status.label;
  indicator.append(icon, label);
  container.append(indicator);
}

export function makeExternalLink(url, label, className = "model-card-link") {
  if (!url) return null;
  const link = document.createElement("a");
  link.className = className;
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.onclick = (event) => {
    event.stopPropagation();
  };

  const icon = document.createElement("img");
  icon.src = "/icons/external-link.svg";
  icon.alt = "";
  icon.setAttribute("aria-hidden", "true");
  link.append(icon, document.createTextNode(label));
  return link;
}

export function getTaskLabel(task) {
  const taskLabels = {
    chat: "Chat",
    code: "Code",
    embedding: "Embeddings",
    math: "Math",
    reasoning: "Reasoning",
    text: "Text generation",
    vision: "Vision",
  };
  return taskLabels[task] ?? "Other";
}

export function makeModelCard(model, { onSelect } = {}) {
  const card = document.createElement("article");
  card.className = "model-choice-card";
  card.setAttribute("role", "listitem");
  if (setupViewState.currentModel?.id === model.id) {
    card.classList.add("selected-model-card");
  }

  const selectButton = document.createElement("button");
  selectButton.className = "model-card-select";
  selectButton.type = "button";
  selectButton.disabled = state.isDownloading;
  selectButton.setAttribute(
    "aria-pressed",
    String(setupViewState.currentModel?.id === model.id),
  );

  const main = document.createElement("span");
  main.className = "model-card-main";
  const group = modelSeriesById.get(model.id);
  if (group?.icon) {
    const icon = document.createElement("img");
    icon.className = "model-card-icon";
    icon.src = group.icon;
    icon.alt = "";
    icon.setAttribute("aria-hidden", "true");
    main.append(icon);
  } else {
    const icon = document.createElement("img");
    icon.className = "model-card-icon model-card-generic-icon";
    icon.src = "/icons/cpu.svg";
    icon.alt = "";
    icon.setAttribute("aria-hidden", "true");
    main.append(icon);
  }

  const info = document.createElement("span");
  info.className = "model-card-info";
  const heading = document.createElement("span");
  heading.className = "model-card-title";
  heading.textContent = model.name;
  const metadata = document.createElement("span");
  metadata.className = "model-card-metadata";
  const creator = model.creator ?? group?.creator;
  metadata.textContent = [
    group?.groupName,
    creator,
    `${model.parameterCount} parameters`,
    getTaskLabel(model.task),
  ]
    .filter(Boolean)
    .join(" · ");
  info.append(heading, metadata);
  main.append(info);
  // The status badge has no action of its own, so it belongs inside the
  // select button: it shares the card's background and hover. Only the
  // model card link stays outside the button, in the footer, because
  // clicking it is deliberately not equivalent to clicking the card.
  appendModelStatus(main, model);
  selectButton.append(main);
  if (onSelect) {
    selectButton.addEventListener("click", () => onSelect(model));
  }
  card.append(selectButton);

  const link = makeExternalLink(model.modelCardUrl, "Model card");
  if (link) {
    const footer = document.createElement("div");
    footer.className = "model-card-footer";
    footer.append(link);
    card.append(footer);
  }
  return card;
}

export function makeEmptyMessage(message) {
  const element = document.createElement("p");
  element.className = "setup-empty-message";
  element.textContent = message;
  return element;
}
