import {
  allModelGroups,
  makeEmptyMessage,
  makeModelCard,
  modelSeriesById,
} from "./shared.js";

const allModels = allModelGroups.flatMap(({ models }) => models);
const knownTasks = new Set([
  "chat",
  "code",
  "embedding",
  "math",
  "reasoning",
  "text",
  "vision",
]);

function getSizeInBillions(parameterCount) {
  const match = parameterCount.match(/^(\d+(?:\.\d+)?)([BM])$/i);
  if (!match) return null;

  const value = Number(match[1]);
  return match[2].toUpperCase() === "M" ? value / 1000 : value;
}

function matchesSize(model, sizeFilter) {
  if (sizeFilter === "all") return true;

  const size = getSizeInBillions(model.parameterCount);
  if (size === null) return false;
  if (sizeFilter === "compact") return size <= 3;
  if (sizeFilter === "balanced") return size > 3 && size <= 8;
  return size > 8;
}

function matchesQuery(model, query) {
  const group = modelSeriesById.get(model.id);
  const content = [
    model.name,
    model.creator,
    group?.creator,
    group?.groupName,
    model.description,
    model.parameterCount,
    ...model.variants,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return content.includes(query);
}

function getFilteredModels() {
  const query = document
    .getElementById("model-search")
    .value.trim()
    .toLowerCase();
  const family = document.getElementById("model-family-filter").value;
  const task = document.getElementById("model-task-filter").value;
  const size = document.getElementById("model-size-filter").value;

  return allModels.filter((model) => {
    const group = modelSeriesById.get(model.id);
    return (
      (!query || matchesQuery(model, query)) &&
      (family === "all" || group?.groupId === family) &&
      (task === "all" ||
        (task === "other"
          ? !knownTasks.has(model.task)
          : model.task === task)) &&
      matchesSize(model, size)
    );
  });
}

export function renderModelCatalog(onSelectModel) {
  const modelList = document.getElementById("model-list");
  const resultCount = document.getElementById("model-result-count");
  const filteredModels = getFilteredModels();
  const fragment = document.createDocumentFragment();

  for (const model of filteredModels) {
    fragment.append(makeModelCard(model, { onSelect: onSelectModel }));
  }

  if (!filteredModels.length) {
    fragment.append(
      makeEmptyMessage(
        "No models match these filters. Clear filters or try a different search.",
      ),
    );
  }

  modelList.replaceChildren(fragment);
  resultCount.textContent = `Showing ${filteredModels.length} of ${allModels.length} models`;
}

function makeSelectItem(value, label) {
  const item = document.createElement("cds-select-item");
  item.setAttribute("value", value);
  item.setAttribute("label", label);
  item.textContent = label;
  return item;
}

export function initModelCatalog(onSelectModel) {
  const modelSearch = document.getElementById("model-search");
  const familyFilter = document.getElementById("model-family-filter");
  const taskFilter = document.getElementById("model-task-filter");
  const sizeFilter = document.getElementById("model-size-filter");

  for (const group of allModelGroups) {
    familyFilter.append(makeSelectItem(group.groupId, group.groupName));
  }

  renderModelCatalog(onSelectModel);

  // Carbon components emit their own events instead of native input/change.
  modelSearch.addEventListener("cds-search-input", () =>
    renderModelCatalog(onSelectModel),
  );
  [familyFilter, taskFilter, sizeFilter].forEach((filter) => {
    filter.addEventListener("cds-select-selected", () =>
      renderModelCatalog(onSelectModel),
    );
  });
  document
    .getElementById("clear-model-filters")
    .addEventListener("click", () => {
      modelSearch.value = "";
      familyFilter.value = "all";
      taskFilter.value = "all";
      sizeFilter.value = "all";
      renderModelCatalog(onSelectModel);
      modelSearch.focus();
    });
}
