import { v, ConvexError } from "convex/values";
import { action } from "../_generated/server";
import { internal } from "../_generated/api";
import { MODELS, IMAGE_LIMITS } from "../lib/models";
import { chicagoDay, type CapVerdict } from "../lib/imageCap";
import {
  callGemini,
  toConvexError,
  GeminiCallError,
  type GeminiPart,
  type GeminiResponseJson,
} from "../lib/geminiClient";
import { buildEnhancedPrompt, buildRefinePrompt } from "./prompts";

// =============================================================================
// Site Visualization Generation - Nano Banana 3
// =============================================================================

// Retry settings for the shared Gemini caller
const RETRIES_PER_MODEL = 3;
const BASE_DELAY_MS = 3000;

// Zoning context type
export const zoningContextObject = v.object({
    zoningDistrict: v.optional(v.string()),
    zoningCategory: v.optional(v.string()),
    maxHeight: v.optional(v.number()),
    maxStories: v.optional(v.number()),
    setbacks: v.optional(
      v.object({
        front: v.number(),
        side: v.number(),
        rear: v.number(),
      })
    ),
    maxFAR: v.optional(v.number()),
    overlayZones: v.optional(v.array(v.string())),
    historicDistrict: v.optional(v.boolean()),
    neighborhood: v.optional(v.string()),
    // Lot dimensions for scale accuracy
    lotSizeSqFt: v.optional(v.number()),
    lotDimensions: v.optional(
      v.object({
        width: v.number(),  // feet
        depth: v.number(),  // feet
      })
    ),
});
const zoningContextValidator = v.optional(zoningContextObject);

// Same sampling and 2K output for every image call. Without imageSize the output
// matches the input size (a 512px upload came back 512px).
// No maxOutputTokens: Nano Banana 3 answers 400 "max_output_tokens is not supported for this model".
const GENERATION_CONFIG = {
  temperature: 0.7,
  topP: 0.9,
  responseModalities: ["TEXT", "IMAGE"],
  imageConfig: { imageSize: IMAGE_LIMITS.outputSize },
};

/**
 * Sign-in check, then reserve a daily slot, then run the model call.
 * A failed call gives the slot back, so only successful images count.
 * Pure (no Convex runtime) so tests can load it.
 */
export async function runCapped<T>(deps: {
  userId: string | null;
  reserve: () => Promise<CapVerdict>;
  release: () => Promise<void>;
  call: () => Promise<T>;
}): Promise<T> {
  if (!deps.userId) {
    throw new ConvexError({ kind: "bad_key", message: "Please sign in to use the visualizer." });
  }
  const verdict = await deps.reserve();
  if (!verdict.ok) {
    throw new ConvexError({ kind: "rate_limited", message: verdict.message });
  }
  try {
    return await deps.call();
  } catch (error) {
    try {
      await deps.release();
    } catch (releaseError) {
      console.error("Could not give the daily slot back:", releaseError);
    }
    throw error;
  }
}

interface ImageReply {
  generatedImageBase64: string;
  responseText: string;
  modelUsed: string;
}

interface GenerateResult {
  success: true;
  generatedImageBase64: string | null;
  enhancedPrompt: string;
  responseText: string;
  generationTimeMs: number;
  modelUsed: string;
}

interface RefineResult {
  success: true;
  generatedImageBase64: string | null;
  generationTimeMs: number;
  modelUsed: string;
}

type InlinePart = { inlineData: { mimeType: string; data: string } };

/**
 * One image-model call. Retry, fallback model and plain-English errors live in the
 * shared caller. A reply only counts if the first candidate holds an image part;
 * anything else throws so the caller's slot is released.
 */
async function callImageModel(parts: Array<InlinePart | { text: string }>): Promise<ImageReply> {
  let reply: Awaited<ReturnType<typeof callGemini>>;
  try {
    reply = await callGemini({
      pair: MODELS.image,
      body: { contents: [{ parts }], generationConfig: GENERATION_CONFIG },
      retriesPerModel: RETRIES_PER_MODEL,
      baseDelayMs: BASE_DELAY_MS,
      accept: (json: GeminiResponseJson) =>
        (json.candidates?.[0]?.content?.parts ?? []).some((p: GeminiPart) => !!p.inlineData),
    });
  } catch (error) {
    if (error instanceof GeminiCallError) {
      console.error(error.failure.detail);
    } else {
      console.error(error);
    }
    throw toConvexError(error);
  }

  let generatedImageBase64: string | null = null;
  let responseText = "";
  for (const part of reply.json.candidates?.[0]?.content?.parts ?? []) {
    if (part.inlineData) {
      generatedImageBase64 = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
    } else if (part.text) {
      responseText = part.text;
    }
  }
  if (!generatedImageBase64) {
    throw toConvexError(new Error("Image model replied without an image"));
  }
  return { generatedImageBase64, responseText, modelUsed: reply.modelUsed.id };
}

/**
 * Generate a site visualization on Nano Banana 3.
 * Supports both full image generation and masked inpainting.
 * Requires sign-in and counts against the daily image cap.
 */
export const generate = action({
  args: {
    sourceImageBase64: v.string(), // Base64 encoded source image
    maskImageBase64: v.optional(v.string()), // Optional mask for inpainting
    prompt: v.string(),
    zoningContext: zoningContextValidator,
    address: v.optional(v.string()),
    coordinates: v.optional(v.array(v.number())),
    sourceType: v.optional(v.union(
      v.literal("map"),
      v.literal("street_view"),
      v.literal("upload")
    )),
    maskDescription: v.optional(v.string()), // Client-side description of mask location
    variation: v.optional(v.number()), // 0 (or absent), 1, 2: asks for a different design
  },
  handler: async (ctx, args): Promise<GenerateResult> => {
    const startTime = Date.now();
    const userId = (await ctx.auth.getUserIdentity())?.subject ?? null;
    const day = chicagoDay(Date.now());

    // Determine view type based on source
    const viewType = args.sourceType === 'street_view' ? 'street' :
                     args.sourceType === 'map' ? 'aerial' : 'unknown';

    // Build enhanced prompt with zoning context, mask description, and view type
    const enhancedPrompt = buildEnhancedPrompt(
      args.prompt,
      args.zoningContext,
      args.address,
      args.maskDescription || (args.maskImageBase64 ? "the masked/highlighted region" : undefined),
      viewType
    );

    // Prepare image parts for multimodal request: source image, then optional mask
    const sourceMime = /^data:(image\/[\w.+-]+);base64,/.exec(args.sourceImageBase64)?.[1] ?? "image/png";
    const imageParts: InlinePart[] = [
      {
        inlineData: {
          mimeType: sourceMime,
          data: args.sourceImageBase64.replace(/^data:image\/\w+;base64,/, ""),
        },
      },
    ];
    if (args.maskImageBase64) {
      imageParts.push({
        inlineData: {
          mimeType: "image/png",
          data: args.maskImageBase64.replace(/^data:image\/\w+;base64,/, ""),
        },
      });
    }

    const variationNote =
      args.variation === 1 || args.variation === 2
        ? `\nThis is alternative ${args.variation + 1} of 3: make a clearly different design from the others (different massing, materials or roofline).`
        : "";
    const text =
      (args.maskImageBase64
        ? `I have provided a source image and a mask image (white areas indicate regions to modify). ${enhancedPrompt}`
        : `I have provided a reference image of a site. ${enhancedPrompt}`) + variationNote;

    const reply = await runCapped({
      userId,
      reserve: () => ctx.runMutation(internal.visualization.usage.reserve, { userId: userId ?? "" }),
      release: async () => {
        await ctx.runMutation(internal.visualization.usage.release, { userId: userId ?? "", day });
      },
      call: () => callImageModel([...imageParts, { text }]),
    });

    return {
      success: true,
      generatedImageBase64: reply.generatedImageBase64,
      enhancedPrompt,
      responseText: reply.responseText,
      generationTimeMs: Date.now() - startTime,
      modelUsed: reply.modelUsed,
    };
  },
});

/**
 * Refine a chosen image: resend it with one instruction, no conversation state.
 * Requires sign-in and counts against the daily image cap.
 */
export const refine = action({
  args: {
    imageBase64: v.string(),
    instruction: v.string(),
  },
  handler: async (ctx, args): Promise<RefineResult> => {
    const startTime = Date.now();
    const userId = (await ctx.auth.getUserIdentity())?.subject ?? null;
    const day = chicagoDay(Date.now());

    const mimeType = /^data:(image\/[\w.+-]+);base64,/.exec(args.imageBase64)?.[1] ?? "image/jpeg";
    const data = args.imageBase64.replace(/^data:image\/[\w.+-]+;base64,/, "");

    if (!args.instruction.trim()) {
      throw new ConvexError({ kind: "unknown", message: "Type what to change first." });
    }

    const reply = await runCapped({
      userId,
      reserve: () => ctx.runMutation(internal.visualization.usage.reserve, { userId: userId ?? "" }),
      release: async () => {
        await ctx.runMutation(internal.visualization.usage.release, { userId: userId ?? "", day });
      },
      call: () =>
        callImageModel([{ inlineData: { mimeType, data } }, { text: buildRefinePrompt(args.instruction) }]),
    });

    return {
      success: true,
      generatedImageBase64: reply.generatedImageBase64,
      generationTimeMs: Date.now() - startTime,
      modelUsed: reply.modelUsed,
    };
  },
});
