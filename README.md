# pi-ddg-image

DuckDuckGo image search extension for [pi](https://pi.dev). No API key required.

## Installation

```bash
pip3 install ddgs      # required Python dependency
git clone https://github.com/shourovrm/pi-ddg-image
cd pi-ddg-image
```

Add to your pi `settings.json` packages list:

```json
{
  "packages": [
    "/path/to/pi-ddg-image"
  ]
}
```

Then `/reload` in pi.

## Usage

Ask naturally:

```
Search for sunset at beach images
```

Or use the tool directly: `ddg_image_search(query="sunset at beach", max_results=5)`

## Features

- Returns image URLs, inline thumbnails, titles, dimensions, source domains
- Supports all DDG filters: region, safesearch, size, color, type, layout, license, timelimit
- Thumbnails fetched as base64 and rendered inline (model must support images)

## Requirements

- [pi](https://pi.dev)
- Python 3 + [ddgs](https://pypi.org/project/duckduckgo-search/)
