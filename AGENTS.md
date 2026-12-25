# AGENTS.md

## Project Overview

- Web app (Vite + Vanilla JS) showcasing WebLLM for running small LLMs in the browser.
- Supports 3 navigation views: setup (model installation), chat (the showcase), and insights (placeholder, will contain an explanation as to what is happening).
- Includes chat messaging, token/prompt visualizations, and model download/configuration.
- Meant for educational purposes, not as a chatbot, therefore AI inteligence itself, or usage convenience are not important, this project is meant to showcase how Generative AI works, and showcase the Inference, all self-contained in a static site, for accessibility.

## Development & Build Commands

- `npm install`: Installs dependencies.
- `npm start`: Starts the local Vite development server.
- `npm run build`: Builds the project for production.
- `npm run test`: Runs test suite.
- `npm run lint`: Runs the linter.

## Codebase Architecture & Key Directories

- `src/`: Application source code, you will do 99% of the work in here.
- `tests/`: Test files and test configurations.

### File Catalog

- `vite.config.js`: Contains Vite configuration, entry points, CSS imports, and other build/serve settings.
- `eslint.config.js`: ESLint configuration defining linting rules and target files; JavaScript files use LF line endings.
- `package.json`: Contains project metadata, dependencies, and npm script commands.
- `tests/markdownFormatter.test.js`: Regression tests for Markdown rendering, code whitespace, keyboard-focusable code blocks, HTML escaping, and remote image suppression.
- `tests/uiOverlays.test.js`: Unit tests for tooltip viewport positioning, notification option normalization, and modal state helpers.
- `tests/webgpuData.test.js`: Tests the WebGPU data snapshot for unloaded and loaded model memory estimates.
- `public/`: Contains local model-series logos and the shared external-link icon.
- `public/icons/`: Contains local Lucide interface icons and their ISC license for home navigation, search, model status, and device indicators.

- `src/index.html`: The main HTML entry point for the application, containing raw HTML and import maps.
- `src/index.js`: The primary JavaScript entry point; initializes application modules, shared UI overlays, and global error handlers.
- `src/style.css`: Global styles and CSS rules, including design tokens in `:root`.
- `src/config/constants.js`: Application constants and default configuration values, contains the default model, system prompt and available navigation ids.
- `src/models/model_data.json`: Catalog metadata for the model series and models (names, short per-model descriptions, tasks, variants, model card URLs), plus the recommended models, the variant legend, and `blacklisted_models`, a list of model ids (or variant ids) that are hidden from the catalog, currently the embedding and vision models. Per-model descriptions are 1-3 short lines (75 characters per line), avoid mentioning on-device use, and spell out name keywords (e.g. IT = instruction-tuned, 4K = 4096-token context) so they are web-searchable for non-technical users.
- `src/services/chatService.js`: A service for chatView.js, handles the async loop for streaming tokens from the model, including usage-only chunks requested with `stream_options.include_usage`.
- `src/services/webllmEngine.js`: A service for modelSetup.js and chatService.js, handles initializing and reloading the WebLLM backend, unloading models, listing available models, and forwarding model-load progress reports.
- `src/state/appState.js`: Contains the application state, including the current messages, the currently selected model, the currently loaded model, model download/loading state, whether inference is stopped, paused, generating (inference), the active `completion` iterator (null when idle), the placeholder chat view selection, and live probability visibility.
- `src/state/storageData.js`: Exposes origin storage estimates, downloaded WebLLM model counts and cache size measurements through module exports and `window.storageData`.
- `src/state/webgpuData.js`: Exposes WebGPU availability, adapter capabilities, device memory information, and the loaded model's WebLLM VRAM requirement estimate through module exports and `window.webgpuData`.
- `src/ui/chatView.js`: Renders the full-height conversation, right-aligned user frames, unboxed Markdown assistant responses, the message composer, real WebLLM usage totals, model metadata, and inference error/status handling. Reset clears messages and token usage while preserving the customized system prompt.
- `src/ui/chatSettings.js`: Controls the accessible generation-settings drawer, sampling inputs, system-prompt editing/locking, placeholder chat/text/token radio selection, and optional live probability panel visibility.
- `src/ui/chat.css`: Contains the dedicated responsive dark-mode styles for the chat workspace, reading column, toolbar, settings drawer, composer, and probability panel.
- `src/ui/controls.js`: Binds pause, stop, reset, and the generation-speed slider; synchronizes button, sampling-input, send-button, and generation-status states with the streaming service.
- `src/ui/modelSetup.js`: Preserves the model setup module entry point and re-exports its initializer.
- `src/ui/modelSetup/index.js`: Orchestrates the searchable model catalog and refreshes the selected-model details.
- `src/ui/modelSetup/modelCatalog.js`: Renders all available models and handles search, family, task, and size filters. The task filter has separate groups for chat, code, math, reasoning, vision, embeddings, and text generation.
- `src/ui/modelSetup/downloadStep.js`: Handles selected-model formats, download/loading, cache checks, segmented progress, and download button state.
- `src/ui/modelSetup/webgpuCapability.js`: Displays WebGPU availability, explains requirements in the shared modal, blocks model actions when WebGPU is unavailable, and shows a warning modal (with a warning icon and a stacked "More info" link) on each page load when WebGPU is unavailable.
- `src/ui/modelSetup/shared.js`: Provides shared model catalog state and reusable setup UI helpers used across steps. Hides the models blacklisted in `model_data.json` (matched by model id or variant id) and gives undocumented (uncatalogued) models no model card link.
- `src/ui/navigation.js`: Handles the collapsible navigation sidebar, view switching, the full-height chat workspace class, and whether navigation to chat / insights is allowed. Exposes a function for blocking / allowing navigation from chat / insights; navigating to chat while a model does not exist shouldn't be allowed as usage will always fail and confuse the user.
- `src/ui/modal/`: Provides the reusable accessible native `<dialog>` component (`openModal`, `closeModal`, `isModalOpen`, `getModalStackDepth`, `initModal`) with a dimmed backdrop, optional title, HTML content, and an X close button. Modals stack: opening a new modal while one is open places it on top, and closing it returns to the previous modal; only the bottom-most modal dims the backdrop (stacked modals get a transparent `::backdrop` via the `ui-modal--stacked` class). `openModal` accepts an optional `variant` (e.g. `"warning"`) applied as a `ui-modal--<variant>` class.
- `src/ui/tooltip/`: Provides the instant cursor-following tooltip (`initTooltip`, `attachTooltip`, `detachTooltip`, `showTooltip`, `hideTooltip`, `computeTooltipPosition`) to supersede native HTML `title` attributes, with viewport clamping, keyboard focus support for `[data-tooltip]` elements, and reparenting into open native dialogs so tooltips remain visible in the browser's top layer.
- `src/ui/notification/`: Provides the bottom-right overlay notification system (`showNotification`, `dismissNotification`, `clearNotifications`, `initNotifications`) supporting `info`, `success`, `warning`, and `error` types, per-notification customizable `autoDismiss` / `duration`, pause-on-hover/focus, and an X dismiss button.
- `src/ui/overlays.css`: Styles for the shared modal dialog, cursor-following tooltip, and bottom-right notification overlay components using the project's CSS design tokens.
- `src/ui/tokenDiagnosticsView.js`: Contains token formatting, chosen/special-token registration, probability-chart rendering, and diagnostics reset helpers. Chosen and special tokens are preserved in the hidden `#legacy-token-diagnostics` markup for future text/token views; only the optional live probability panel is visible in the current chat UI.
- `src/ui/specialTokens/`: JSON catalogs for visible formatting marks and technical/special token descriptions.
- `src/utils/probabilityMath.js`: Contains the probability math, which is used to convert the token odds given by the backend into real probabilities (accounting for temperature, and accounting for top-p to show the real probabilities of the tokens).
- `src/utils/errorHandler.js`: Captures uncaught browser errors and promise rejections, classifies known failures into user-facing guidance (including browser-specific site-data cleanup instructions for storage errors), and displays persistent error notifications via `src/ui/notification/notification.js`. Unknown errors are passed through as text when available.
- `src/utils/markdownFormatter.js`: Renders assistant responses as safe Markdown for chat display, including keyboard-focusable code blocks for horizontal scrolling.
- `src/utils/logger.js`: Contains the logic for checking whether debug is enabled and passing logged information to the console.
- `src/utils/debug.js`: Exposes a `window.query` namespace in the browser DevTools console for querying live application state. Add new queries to the `QUERIES` map inside this file. Current commands: `query.help()`, `query.appState()`, `query.completionStatus()`.

## Agent Guidelines & Conventions

- This project uses Vanilla JS, so no React, or other frontend frameworks. All UI components are built using Vanilla JS and HTML.
- Don't use TailwindCSS, you can use the existing CSS, but don't add new Tailwind classes.
- This project does not contain chat history, please do not hallucinate it containing chat history.
- When adding new files, be sure to document what they do and what they are for in this file `AGENTS.md`, try to keep the style similair to the rest of this file.

### Token Diagnostics

- Special tokens must be highlighted in green so they are visually distinct from ordinary tokens. In `src/style.css`, use the existing `.chosen-token-span.end-token` style for a special token in the chosen-token stream and `.special-tokens-list li.model-end-token` for its entry in the special-token list.
- In `src/ui/tokenDiagnosticsView.js`, pass `true` as the second argument to `appendChosenTokenVisual(tokenText, true)` to apply the green chosen-token style. Use `highlightModelEndToken(tokenText)` to find or add the corresponding special-token list entry and apply its green highlight. Follow this pattern for other special tokens rather than introducing a different highlight color.
  The most notable special tokens are <|im_end|> and markdown ``` start and end.
- The current chat intentionally hides `#legacy-token-diagnostics`; do not delete its chosen-token and special-token markup or the corresponding functions in `tokenDiagnosticsView.js`. They remain live during streaming so the future text/token views can reuse them. The separate `#probabilities-panel` is optional and controlled by `chatSettings.js`.

### Logging

- The project supports logging functionality, you can enable it by running `setDebug(true)` in the console, and disable it by running `setDebug(false)`. You can also just (temporarily) edit `src/config/constants.js` to change the default debug mode.
- In order to add logging to any file you need to import the logger from `src/utils/logger.js` usually via `import { logger } from "../utils/logger.js";`.
- Don't add logging to files that are not relevant to the feature you are working on. Use:
  - `logger.debug` for debugging information, such as backend calls and how the app reacts to events.
  - `logger.info` for informational messages, such as application flow.
  - `logger.warn` for warnings, things that might cause issues in the future, or you aren't sure about.
  - `logger.error` for errors, things that are clearly wrong or break the application.
- Very important: logs are never saved to a file, since this is a static site.
