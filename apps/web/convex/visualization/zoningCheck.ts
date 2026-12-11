import { v, ConvexError } from "convex/values";
import { action } from "../_generated/server";
import { MODELS } from "../lib/models";
import { callGemini, toConvexError, GeminiCallError, type GeminiResponseJson } from "../lib/geminiClient";
import { zoningContextObject } from "./generate";

// A conceptual read of a render against the zoning numbers. No image is produced,
// so this does not touch the daily image cap.

export type Fit = "yes" | "no" | "unclear";

export interface ZoningCheckResult {
  estimatedStories: number | null;
  heightFits: Fit;
  setbacksFit: Fit;
  summary: string;
}

interface ZoningNumbers {
  zoningDistrict?: string;
  maxHeight?: number;
  maxStories?: number;
  setbacks?: { front: number; side: number; rear: number };
}

const EMPTY_SUMMARY = "The check could not read this image.";
const SUMMARY_MAX_CHARS = 300;

function toFit(value: unknown): Fit {
  return value === "yes" || value === "no" ? value : "unclear";
}

// Plain prose is shown as the summary. JSON-looking text that did not parse
// (usually a reply cut off mid-way) is never shown raw.
function degraded(text: string, jsonLike: boolean): ZoningCheckResult {
  return {
    estimatedStories: null,
    heightFits: "unclear",
    setbacksFit: "unclear",
    summary: jsonLike ? EMPTY_SUMMARY : text.trim().slice(0, SUMMARY_MAX_CHARS) || EMPTY_SUMMARY,
  };
}

/** Parse the model's reply (raw JSON or a ```json fence). Never throws. */
export function parseZoningCheck(text: string): ZoningCheckResult {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const candidate = (fenced ? fenced[1] : text).trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    return degraded(text, /^(\{|\[|```)/.test(text.trim()));
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return degraded(text, true);
  const obj = parsed as Record<string, unknown>;
  const stories = obj.estimatedStories;
  return {
    estimatedStories: typeof stories === "number" && Number.isFinite(stories) ? stories : null,
    heightFits: toFit(obj.heightFits),
    setbacksFit: toFit(obj.setbacksFit),
    summary: typeof obj.summary === "string" && obj.summary.trim() ? obj.summary : EMPTY_SUMMARY,
  };
}

/** The question put to the reasoning model, with the numbers it must judge against. */
export function buildZoningCheckPrompt(z: ZoningNumbers): string {
  const lines: string[] = [
    "You are looking at an architectural render of a proposed building. Give a conceptual read of whether it appears to fit these zoning numbers.",
    "",
    "ZONING NUMBERS:",
  ];
  if (z.zoningDistrict) lines.push(`- Zoning district: ${z.zoningDistrict}`);
  if (z.maxHeight !== undefined) lines.push(`- Maximum height: ${z.maxHeight} feet`);
  if (z.maxStories !== undefined) lines.push(`- Maximum stories: ${z.maxStories}`);
  if (z.setbacks) {
    lines.push(`- Setbacks: front ${z.setbacks.front} ft, side ${z.setbacks.side} ft, rear ${z.setbacks.rear} ft`);
  }
  lines.push(
    "",
    "Return ONLY JSON with exactly these four keys:",
    '{ "estimatedStories": number or null, "heightFits": "yes" | "no" | "unclear", "setbacksFit": "yes" | "no" | "unclear", "summary": "one or two plain sentences" }',
    "",
    'If the picture does not show enough to judge (no clear view of the whole building, no sense of the lot edges), answer "unclear" rather than guessing.',
  );
  return lines.join("\n");
}

function extractText(json: GeminiResponseJson): string {
  return (
    json.candidates?.[0]?.content?.parts
      ?.filter((p) => p.text)
      .map((p) => p.text)
      .join("") ?? ""
  );
}

/** Ask the reasoning model whether a render appears to fit the zoning numbers. Requires sign-in. */
export const checkRender = action({
  args: {
    imageBase64: v.string(),
    zoningContext: zoningContextObject,
  },
  handler: async (ctx, args): Promise<ZoningCheckResult> => {
    const userId = (await ctx.auth.getUserIdentity())?.subject ?? null;
    if (!userId) {
      throw new ConvexError({ kind: "bad_key", message: "Please sign in to use the visualizer." });
    }

    const mimeType = /^data:(image\/[\w.+-]+);base64,/.exec(args.imageBase64)?.[1] ?? "image/jpeg";
    const data = args.imageBase64.replace(/^data:image\/[\w.+-]+;base64,/, "");

    const body = {
      contents: [
        {
          parts: [
            { inlineData: { mimeType, data } },
            { text: buildZoningCheckPrompt(args.zoningContext) },
          ],
        },
      ],
      // Thinking tokens count against maxOutputTokens, so match analyze.ts's 8192.
      generationConfig: { temperature: 0.2, maxOutputTokens: 8192, responseMimeType: "application/json" },
    };

    try {
      const reply = await callGemini({
        pair: MODELS.reasoning,
        body,
        thinking: "LOW", // callGemini clamps this to what each model accepts
      });
      return parseZoningCheck(extractText(reply.json));
    } catch (error) {
      if (error instanceof GeminiCallError) console.error(error.failure.detail);
      else console.error(error);
      throw toConvexError(error);
    }
  },
});
