# obviewus

**obviewus** is a viewer for OKF 0.2 knowledge bundles. It opens Markdown bundles from a local folder or directly from a public GitHub repository and presents their concepts as an interactive graph.

## Features

- Open a local OKF bundle folder
- Open a public GitHub OKF bundle without GitHub authentication
- Explore concepts in graph or list view
- Drag nodes and pan the graph canvas
- Zoom, reset, search, and filter concepts
- Read Markdown source and rendered preview
- Read the rendered preview aloud with word highlighting and automatic scrolling
- Optionally use an ElevenLabs voice for read aloud, configured from Preferences (desktop app)
- View relationships created from Markdown links

## Web development

```powershell
npm install
npm run dev
```

Create a production web build with:

```powershell
npm run build
```

## Desktop development

The Windows desktop app is built with Wails v2. The Wails CLI and Go are required.

```powershell
cd desktop
wails dev
```

Build the Windows executable with:

```powershell
wails build
```

The executable is written to `desktop/build/bin/obviewus.exe`. Windows users need the Microsoft WebView2 Runtime.

## Bundle format

An OKF bundle is a folder containing an `index.md` metadata document and Markdown concept files. Concept files use YAML frontmatter such as `id`, `title`, `type`, `description`, `tags`, `status`, and `trust`. Relative Markdown links between concept files become graph relationships.

## Release

Download the latest Windows build from the [GitHub releases page](https://github.com/bhagatabhijeet/obviewus/releases).
