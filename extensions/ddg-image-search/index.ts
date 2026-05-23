import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { spawn } from "node:child_process";

/**
 * DuckDuckGo Image Search Extension
 *
 * Registers a `ddg_image_search` tool using the `ddgs` Python package
 * (pip install ddgs). No API key required — queries DDG directly.
 *
 * Each result includes title, full image URL, thumbnail (inline base64),
 * dimensions, source domain, and source page URL.
 */

const PYTHON_SCRIPT = `
import json, sys
from ddgs import DDGS
try:
    ddgs = DDGS()
    kwargs = json.loads(sys.stdin.read())
    results = list(ddgs.images(**kwargs))
    print(json.dumps(results, default=str))
except Exception as e:
    print(json.dumps({"error": str(e)}))
    sys.exit(1)
`;

interface ImageResult {
  title: string;
  image: string;
  thumbnail: string;
  url: string;
  height: string;
  width: string;
  source: string;
}

function searchDDGImages(params: {
  query: string;
  max_results?: number;
  region?: string;
  safesearch?: string;
  timelimit?: string;
  size?: string;
  color?: string;
  type_image?: string;
  layout?: string;
  license_image?: string;
}): Promise<ImageResult[]> {
  return new Promise((resolve, reject) => {
    const kwargs: Record<string, unknown> = {
      query: params.query,
      max_results: params.max_results ?? 5,
    };
    if (params.region) kwargs.region = params.region;
    if (params.safesearch) kwargs.safesearch = params.safesearch;
    if (params.timelimit) kwargs.timelimit = params.timelimit;
    if (params.size) kwargs.size = params.size;
    if (params.color) kwargs.color = params.color;
    if (params.type_image) kwargs.type_image = params.type_image;
    if (params.layout) kwargs.layout = params.layout;
    if (params.license_image) kwargs.license_image = params.license_image;

    const proc = spawn("python3", ["-c", PYTHON_SCRIPT], {
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    proc.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });

    proc.on("error", (err) => {
      reject(new Error(`Failed to spawn python3: ${err.message}`));
    });

    proc.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`ddgs exited with code ${code}: ${stderr || stdout}`));
        return;
      }
      try {
        const parsed = JSON.parse(stdout);
        if (parsed.error) {
          reject(new Error(parsed.error));
          return;
        }
        resolve(parsed as ImageResult[]);
      } catch (err) {
        reject(new Error(`Failed to parse ddgs output: ${err instanceof Error ? err.message : String(err)}`));
      }
    });

    proc.stdin.write(JSON.stringify(kwargs));
    proc.stdin.end();

    // Kill after 30s
    setTimeout(() => {
      proc.kill();
      reject(new Error("ddgs image search timed out"));
    }, 30000);
  });
}

async function fetchThumbnail(url: string): Promise<{ data: string; mimeType: string } | null> {
  try {
    const resp = await fetch(url, {
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return null;
    const contentType = resp.headers.get("content-type") || "";
    if (!contentType.startsWith("image/")) return null;
    const buf = Buffer.from(await resp.arrayBuffer());
    return { data: buf.toString("base64"), mimeType: contentType.split(";")[0] };
  } catch {
    return null;
  }
}

export default function activate(pi: ExtensionAPI) {
  pi.registerTool({
    name: "ddg_image_search",
    label: "DDG Image Search",

    description:
      "Search DuckDuckGo Images. Returns image URLs, inline thumbnails, titles, " +
      "dimensions, and source domains. No API key required.",

    promptSnippet: "Search DuckDuckGo Images and return structured metadata (URL, thumbnail, title, source domain)",

    promptGuidelines: [
      "Use ddg_image_search when the user asks to search for images, find pictures, " +
        "or look up visual content. Prefer over google_image_search when Google API key is unavailable.",
    ],

    parameters: Type.Object({
      query: Type.String({
        description: "Image search query",
      }),
      max_results: Type.Optional(
        Type.Number({
          description: "Maximum number of results to return (1-20, default 5).",
          minimum: 1,
          maximum: 20,
        }),
      ),
      region: Type.Optional(
        Type.String({
          description: "Region code: us-en, ru-ru, etc. Default us-en.",
        }),
      ),
      safesearch: Type.Optional(
        Type.String({
          description: "Safe search: on, moderate, or off. Default moderate.",
        }),
      ),
      timelimit: Type.Optional(
        Type.String({
          description: "Time limit: d (day), w (week), m (month), y (year).",
        }),
      ),
      size: Type.Optional(
        Type.String({
          description: "Image size: Small, Medium, Large, Wallpaper.",
        }),
      ),
      color: Type.Optional(
        Type.String({
          description:
            "Color filter: color, Monochrome, Red, Orange, Yellow, Green, Blue, Purple, Pink, Brown, Black, Gray, Teal, White.",
        }),
      ),
      type_image: Type.Optional(
        Type.String({
          description: "Image type: photo, clipart, gif, transparent, line.",
        }),
      ),
      layout: Type.Optional(
        Type.String({
          description: "Layout: Square, Tall, Wide.",
        }),
      ),
      license_image: Type.Optional(
        Type.String({
          description:
            "License: any, Public, Share, ShareCommercially, Modify, ModifyCommercially.",
        }),
      ),
    }),

    async execute(_toolCallId, params, _signal, _onUpdate, _ctx) {
      const maxResults = Math.round(Math.min(
        Math.max((params.max_results as number | undefined) ?? 5, 1),
        20,
      ));

      try {
        const results = await searchDDGImages({
          query: params.query as string,
          max_results: maxResults,
          region: params.region as string | undefined,
          safesearch: params.safesearch as string | undefined,
          timelimit: params.timelimit as string | undefined,
          size: params.size as string | undefined,
          color: params.color as string | undefined,
          type_image: params.type_image as string | undefined,
          layout: params.layout as string | undefined,
          license_image: params.license_image as string | undefined,
        });

        if (results.length === 0) {
          return {
            content: [{ type: "text", text: `No images found for query: ${params.query}` }],
          };
        }

        // Fetch thumbnails in parallel
        const thumbnails = await Promise.all(
          results.map((r) => fetchThumbnail(r.thumbnail)),
        );

        // Build interleaved image + text content blocks
        const content: Array<
          { type: "text"; text: string } | { type: "image"; data: string; mimeType: string }
        > = [];
        for (let i = 0; i < results.length; i++) {
          const r = results[i];
          const thumb = thumbnails[i];
          if (thumb) {
            content.push({ type: "image", data: thumb.data, mimeType: thumb.mimeType });
          }
          content.push({
            type: "text",
            text: [
              `[${i + 1}] ${r.title}`,
              `Image: ${r.image}`,
              `Source: ${r.source} — ${r.url}`,
              `Size: ${r.width}×${r.height}`,
            ].join("\n"),
          });
        }

        return {
          content,
          details: { results, query: params.query },
        };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return {
          content: [
            {
              type: "text",
              text: `Error: DuckDuckGo Image Search failed: ${msg}\n\nMake sure the 'ddgs' Python package is installed: pip3 install ddgs`,
            },
          ],
        };
      }
    },
  });
}
