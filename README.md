# Canvasly — Creative Studio

A local-first, browser-based design editor built with **HTML5, CSS3 and vanilla JavaScript**. No login, backend, cloud storage, API key or database server is required.

## Run the project

1. Extract the project folder.
2. Open the folder in Visual Studio Code.
3. Run `index.html` with the VS Code **Live Server** extension, or use any static HTTP server.
4. Open the local URL in a modern browser.

The app uses JavaScript ES modules and IndexedDB, so use a local HTTP server rather than opening the file through a `file://` URL.

## Current working capabilities

- Dashboard with project search, sorting, recent project cards and original starter layouts.
- Canvas projects with multiple pages and custom dimensions.
- Add and edit text, rectangles, rounded rectangles, ellipses, triangles, stars and lines.
- Upload local PNG, JPG, JPEG, WebP and SVG image files (subject to browser support and file size).
- Move, resize, rotate, select, duplicate and delete objects.
- Text font, size, weight, italic, underline and alignment controls.
- Image contain/cover, brightness, contrast, saturation and flips.
- Object order, visibility and lock controls.
- Page background colours, grid overlay, zoom and fit-to-page.
- Undo and redo for canvas operations; keyboard shortcuts for undo, redo, duplicate and save.
- Freehand drawing paths.
- Starter chart and table compositions built from independently editable objects.
- Automatic local saving using IndexedDB; reopen, duplicate and delete projects.
- Download active page as PNG, JPG or SVG; print all project pages to PDF using the browser print dialog.
- Download editable JSON and a ZIP backup; import Canvasly project JSON.

## Local storage and privacy

Projects are stored in the current browser profile on the current device. They are not uploaded or synchronized. Clearing browser site data can remove locally saved projects. Use **Download project** to keep an independent editable backup before clearing browser data or moving to another device.

Uploaded images are embedded as data URLs in the local project. Large assets use browser storage and memory. The app displays storage errors rather than claiming an unsuccessful save was completed.

## Known scope and limitations

This is a functional first implementation of the core design-editor workflow, not a complete feature-for-feature Canva replacement. Advanced multi-track video editing, MP4 encoding, AI generation/background removal, full office-document editing, complex presentation transitions, cloud/team collaboration, stock media search, curved text, SVG path editing, and production-grade group transforms are not implemented. PDF output uses the browser's print-to-PDF workflow. Video and AI features need additional client-side engines or external services; they are not represented as completed controls.

## Browser support

Use a recent desktop version of Chrome, Edge or Firefox. IndexedDB, Canvas 2D, FileReader, Blob downloads and ES modules are required. SVG image uploads and print-to-PDF behaviour can vary by browser. Large project size is limited by available browser storage and device memory.

## Project structure

- `index.html` — dashboard and editor shell
- `css/main.css` — interface and responsive styles
- `js/app.js` — application orchestration and UI
- `js/canvas-engine.js` — canvas object rendering, selection, transforms and history
- `js/storage.js` — IndexedDB persistence
- `js/export-manager.js` — image, SVG, PDF-print, JSON and ZIP exports

## Keyboard shortcuts

- `Ctrl/Cmd + Z`: Undo
- `Ctrl/Cmd + Shift + Z` or `Ctrl/Cmd + Y`: Redo
- `Ctrl/Cmd + D`: Duplicate selected object
- `Ctrl/Cmd + S`: Save project
- `Delete` / `Backspace`: Delete selected object

## Licensing

The project source is original. No Canva trademarks, proprietary Canva code or Canva template files are included. The interface references Google Fonts only for optional typography; system fallbacks are provided. If you need a fully offline build, remove the Google Fonts import from `css/main.css` and use the listed system fallback fonts.
