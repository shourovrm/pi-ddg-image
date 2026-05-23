# Project Memory

## Project Overview

`pi-ddg-image` — pi extension for DuckDuckGo image search. No API key required.

## Key Architecture

- Extension: `extensions/ddg-image-search/index.ts`
- Uses `ddgs` Python package (`pip3 install ddgs`) to query DDG images
- Spawns `python3 -c "..."` subprocess, passes JSON via stdin, gets JSON results
- Fetches thumbnails as base64 inline images (same pattern as old google-image-search ext)
- Registers tool: `ddg_image_search`

## Current State

- Extension built, tested, working
- Package added to `~/.pi/agent/settings.json`
- Replaced google-image-search extension (removed from pi-config-rms)

## Notes / Gotchas

- `ddgs.images()` first positional param is `query`, NOT `keywords` (even though CLI has `-k/--keywords`)
- Python API has `images(self, query, **kwargs)` — pass `query` in kwargs dict
- CLI `-o json` is buggy (empty output) — use Python subprocess instead
- Model must support images for thumbnails to render inline (Gemini, Claude, GPT-4V)

## Open Questions

- None
