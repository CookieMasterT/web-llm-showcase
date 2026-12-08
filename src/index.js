import { initNavigation } from "./ui/navigation.js";
import { initModelSetup } from "./ui/modelSetup.js";
import { initChatView } from "./ui/chatView.js";
import { initControls } from "./ui/controls.js";
import { initModal } from "./ui/modal.js";
import { initTooltip } from "./ui/tooltip.js";
import { initNotifications } from "./ui/notification.js";
import { initLogging } from "./utils/logger.js";
import { initDebugConsole } from "./utils/debug.js";
import { initGlobalErrorHandlers } from "./utils/errorHandler.js";
import { initializeWebGPUData } from "./state/webgpuData.js";
import { initializeStorageData } from "./state/storageData.js";

// Initialize application modules
initializeWebGPUData();
initializeStorageData();
initDebugConsole();
initLogging();
initModal();
initTooltip();
initNotifications();
initGlobalErrorHandlers();
initNavigation();
initModelSetup();
initChatView();
initControls();
