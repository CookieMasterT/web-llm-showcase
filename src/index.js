import { initNavigation } from "./ui/navigation.js";
import { initModelSetup } from "./ui/modelSetup.js";
import { initChatView, resetChat } from "./ui/chatView.js";
import { initChatSettings } from "./ui/chatSettings.js";
import { initControls } from "./ui/controls.js";
import { initModal } from "./ui/modal/modal.js";
import { initTooltip } from "./ui/tooltip/tooltip.js";
import { initNotifications } from "./ui/notification/notification.js";
import { initLogging } from "./utils/logger.js";
import { initDebugConsole } from "./utils/debug.js";
import { initGlobalErrorHandlers } from "./utils/errorHandler.js";
import {
  initializeWebGPUData,
  subscribeToWebGPUData,
} from "./state/webgpuData.js";
import { initializeStorageData } from "./state/storageData.js";
import { maybeShowWebGPUWarning } from "./ui/modelSetup/webgpuCapability.js";

// Initialize application modules
initializeWebGPUData();
maybeShowWebGPUWarning();
subscribeToWebGPUData((data) => {
  const status = document.getElementById("sidebar-model-status");
  const indicator = document.querySelector(".connection-indicator");
  const chatModelName = document.getElementById("chat-model-name");
  if (chatModelName) {
    chatModelName.textContent = data.model.loaded
      ? data.model.id
      : "No model loaded";
  }
  if (!status || !indicator) return;

  indicator.classList.toggle("is-running", data.model.loaded);
  indicator.classList.toggle("is-idle", !data.model.loaded);

  if (!data.model.loaded) {
    status.textContent = "No model running";
    return;
  }

  const memoryMB = data.model.estimatedMemoryMB;
  const memoryEstimate =
    memoryMB === null
      ? "GPU memory estimate unavailable"
      : `Estimated GPU memory: ~${memoryMB >= 1024 ? `${(memoryMB / 1024).toFixed(1)} GB` : `${Math.round(memoryMB)} MB`}`;
  status.textContent = `Model running · ${memoryEstimate}`;
});
initializeStorageData();
initDebugConsole();
initLogging();
initModal();
initTooltip();
initNotifications();
initGlobalErrorHandlers();
initNavigation();
initModelSetup();
initChatSettings();
initChatView();
initControls({ onReset: resetChat });
