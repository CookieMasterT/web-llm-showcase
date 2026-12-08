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

// Initialize application modules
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
