// Carbon Design System bootstrap: registers all <cds-*> components used by
// the app and emits the Carbon theme tokens. Must be imported first.
import "./carbon.js";
import { initNavigation } from "./ui/navigation.js";
import { initModelSetup } from "./ui/modelSetup.js";
import { initChatView, resetChat } from "./ui/chatView.js";
import { initChatSettings } from "./ui/chatSettings.js";
import { initControls } from "./ui/controls.js";
import { initModal } from "./ui/modal/modal.js";
import { initTooltip } from "./ui/tooltip/tooltip.js";
import { initNotifications } from "./ui/notification/notification.js";
import { initThemeToggle } from "./ui/theme.js";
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
  const chatModelName = document.getElementById("chat-model-name");
  if (chatModelName) {
    chatModelName.textContent = data.model.loaded
      ? data.model.id
      : "No model loaded";
  }
});
initializeStorageData();
initDebugConsole();
initLogging();
initModal();
initTooltip();
initNotifications();
initGlobalErrorHandlers();
initThemeToggle();
initNavigation();
initModelSetup();
initChatSettings();
initChatView();
initControls({ onReset: resetChat });
