import { v } from "convex/values";
import { action } from "../_generated/server";
import { MODELS } from "../lib/models";
import {
  callGemini,
  toConvexError,
  GeminiCallError,
  type GeminiPart,
  type GeminiResponseJson,
} from "../lib/geminiClient";

// =============================================================================
// Site Visualization Generation - Nano Banana 3
// =============================================================================

// Retry settings for the shared Gemini caller
const RETRIES_PER_MODEL = 3;
const BASE_DELAY_MS = 3000;

// Output resolution requested from the image model ("1K" = 1024px long side).
const IMAGE_OUTPUT_SIZE = "1K";


// Zoning context type
const zoningContextValidator = v.optional(
  v.object({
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
  })
);

// Milwaukee standard dimensions for scale reference
const MILWAUKEE_SCALE_REFERENCES = {
  // Standard Milwaukee residential lot (varies by neighborhood)
  typicalResidentialLotWidth: 40, // feet (30-50ft typical)
  typicalResidentialLotDepth: 120, // feet (100-150ft typical)
  // Street widths
  residentialStreetWidth: 66, // feet (standard right-of-way)
  arterialStreetWidth: 80, // feet
  alleywayWidth: 16, // feet
  // Building references
  typicalStoryHeight: 10, // feet per story (residential)
  commercialStoryHeight: 12, // feet per story (commercial)
  singleFamilyHomeWidth: 25, // feet (typical narrow lot home)
  // Infrastructure
  sidewalkWidth: 5, // feet
  parkingSpaceWidth: 9, // feet
  parkingSpaceLength: 18, // feet
};

/**
 * Estimate lot dimensions from square footage.
 * Uses common Milwaukee lot aspect ratios (typically 1:3 for residential).
 */
function estimateLotDimensions(sqFt: number): { width: number; depth: number } {
  // Milwaukee residential lots typically have 1:3 width-to-depth ratio
  // For a 4800 sq ft lot, that's about 40ft x 120ft
  const aspectRatio = 3; // depth = 3x width
  const width = Math.sqrt(sqFt / aspectRatio);
  const depth = width * aspectRatio;
  return {
    width: Math.round(width),
    depth: Math.round(depth),
  };
}

/**
 * Build zoning-aware prompt for image generation.
 * Injects zoning constraints and real-world scale references to ensure
 * accurate, proportional visualizations.
 */
function buildEnhancedPrompt(
  userPrompt: string,
  zoningContext?: {
    zoningDistrict?: string;
    zoningCategory?: string;
    maxHeight?: number;
    maxStories?: number;
    setbacks?: { front: number; side: number; rear: number };
    maxFAR?: number;
    overlayZones?: string[];
    historicDistrict?: boolean;
    neighborhood?: string;
    lotSizeSqFt?: number;
    lotDimensions?: { width: number; depth: number };
  },
  address?: string,
  maskDescription?: string,
  viewType?: 'aerial' | 'street' | 'unknown'
): string {
  const parts: string[] = [];

  // Calculate or use provided lot dimensions
  let lotDims = zoningContext?.lotDimensions;
  if (!lotDims && zoningContext?.lotSizeSqFt) {
    lotDims = estimateLotDimensions(zoningContext.lotSizeSqFt);
  }

  // View/Scale context - CRITICAL for proper generation
  parts.push("IMAGE CONTEXT:");
  if (viewType === 'aerial') {
    parts.push("- View Type: Aerial/satellite view from above");
    parts.push("- Scale: Buildings should appear as they would from above, showing rooftops");
  } else if (viewType === 'street') {
    parts.push("- View Type: Street-level perspective view");
    parts.push("- Scale: Buildings should appear at human scale, showing facades");
  } else {
    parts.push("- View Type: Map screenshot - treat as aerial/birds-eye view");
    parts.push("- Scale: Match the scale of existing buildings visible in the image");
  }

  // REAL-WORLD SCALE REFERENCES - CRITICAL for accurate proportions
  parts.push("\nSCALE REFERENCE (use these measurements for accurate proportions):");

  if (lotDims) {
    parts.push(`- LOT SIZE: ${lotDims.width}ft wide x ${lotDims.depth}ft deep (${zoningContext?.lotSizeSqFt ? `${zoningContext.lotSizeSqFt.toLocaleString()} sq ft` : `~${lotDims.width * lotDims.depth} sq ft`})`);
  }

  // Standard Milwaukee measurements
  parts.push(`- STREET WIDTH: ${MILWAUKEE_SCALE_REFERENCES.residentialStreetWidth}ft (standard Milwaukee residential street)`);
  parts.push(`- SIDEWALK: ${MILWAUKEE_SCALE_REFERENCES.sidewalkWidth}ft wide`);
  parts.push(`- STORY HEIGHT: ${MILWAUKEE_SCALE_REFERENCES.typicalStoryHeight}-${MILWAUKEE_SCALE_REFERENCES.commercialStoryHeight}ft per floor`);

  if (zoningContext?.maxHeight) {
    const estimatedStories = Math.floor(zoningContext.maxHeight / MILWAUKEE_SCALE_REFERENCES.typicalStoryHeight);
    parts.push(`- MAX BUILDING: ${zoningContext.maxHeight}ft tall (~${estimatedStories} stories)`);
  }

  // Site context
  parts.push("\nSITE CONTEXT:");
  if (address) {
    parts.push(`- Address: ${address}, Milwaukee, WI`);
  }
  if (zoningContext?.neighborhood) {
    parts.push(`- Neighborhood: ${zoningContext.neighborhood}`);
  }

  // Mask/Edit region - CRITICAL for telling Gemini WHERE to modify
  if (maskDescription) {
    parts.push("\nEDIT REGION:");
    parts.push(`- Modify ONLY ${maskDescription}`);
    parts.push("- Keep all other areas of the image EXACTLY as they are");
    parts.push("- The second image shows the mask: white areas = MODIFY, black areas = KEEP UNCHANGED");
  }

  // Zoning constraints
  if (zoningContext) {
    parts.push("\nZONING CONSTRAINTS (generated image MUST comply):");

    if (zoningContext.zoningDistrict) {
      const category = zoningContext.zoningCategory
        ? ` (${zoningContext.zoningCategory})`
        : "";
      parts.push(`- Zoning District: ${zoningContext.zoningDistrict}${category}`);
    }

    if (zoningContext.maxHeight) {
      parts.push(`- Maximum Height: ${zoningContext.maxHeight} feet`);
    }

    if (zoningContext.maxStories) {
      parts.push(`- Maximum Stories: ${zoningContext.maxStories}`);
    }

    if (zoningContext.setbacks) {
      parts.push(`- Setbacks: Front ${zoningContext.setbacks.front}ft, Side ${zoningContext.setbacks.side}ft, Rear ${zoningContext.setbacks.rear}ft`);
      // Calculate buildable area
      if (lotDims) {
        const buildableWidth = lotDims.width - (zoningContext.setbacks.side * 2);
        const buildableDepth = lotDims.depth - zoningContext.setbacks.front - zoningContext.setbacks.rear;
        parts.push(`- Buildable Footprint: ~${buildableWidth}ft x ${buildableDepth}ft (${Math.round(buildableWidth * buildableDepth).toLocaleString()} sq ft)`);
      }
    }

    if (zoningContext.maxFAR) {
      parts.push(`- Floor Area Ratio (FAR): ${zoningContext.maxFAR}`);
      // Calculate max building area
      if (zoningContext.lotSizeSqFt) {
        const maxBuildingArea = Math.round(zoningContext.lotSizeSqFt * zoningContext.maxFAR);
        parts.push(`- Max Total Floor Area: ${maxBuildingArea.toLocaleString()} sq ft`);
      }
    }

    if (zoningContext.overlayZones && zoningContext.overlayZones.length > 0) {
      parts.push(`- Overlay Zones: ${zoningContext.overlayZones.join(", ")}`);
    }

    if (zoningContext.historicDistrict) {
      parts.push("- Historic District: Yes - must be architecturally compatible with surrounding historic buildings");
    }
  }

  // Architectural context with scale instructions
  parts.push("\nARCHITECTURAL CONTEXT:");
  parts.push("- Milwaukee urban context");
  parts.push("- CRITICAL: Use the SCALE REFERENCE measurements above for accurate proportions");
  parts.push("- A typical Milwaukee house is 25-30ft wide on a 40ft lot");
  parts.push("- Streets in the image are approximately 66ft wide (curb to curb)");
  parts.push("- Use parked cars as scale reference (approximately 15ft long, 6ft wide)");
  parts.push("- Match the EXACT scale of surrounding buildings in the image");

  // User request
  parts.push("\nUSER REQUEST:");
  parts.push(userPrompt);

  // Generation instructions with scale emphasis
  parts.push("\nGENERATION INSTRUCTIONS:");
  parts.push("Generate a photorealistic architectural visualization that:");
  parts.push("1. ONLY modifies the specified edit region (masked area)");
  parts.push("2. Preserves ALL existing buildings, streets, and features outside the mask");
  parts.push("3. Matches the EXACT perspective and lighting of the source image");
  parts.push("4. Uses ACCURATE PROPORTIONS based on the scale references provided");
  parts.push("5. Ensures buildings match real-world dimensions (not oversized or undersized)");
  parts.push("6. Blends seamlessly with the surrounding context");
  parts.push("7. Complies with all zoning constraints listed above");
  parts.push("8. If showing a building, ensure it fits within the lot dimensions specified");

  return parts.join("\n");
}

/**
 * Generate a site visualization on Nano Banana 3.
 * Supports both full image generation and masked inpainting.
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
  },
  handler: async (_ctx, args) => {
    const startTime = Date.now();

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


    // Prepare image parts for multimodal request
    const imageParts: Array<{ inlineData: { mimeType: string; data: string } }> = [];

    // Add source image
    const sourceImageData = args.sourceImageBase64.replace(/^data:image\/\w+;base64,/, "");
    imageParts.push({
      inlineData: {
        mimeType: "image/png",
        data: sourceImageData,
      },
    });

    // Add mask if provided (for inpainting)
    if (args.maskImageBase64) {
      const maskImageData = args.maskImageBase64.replace(/^data:image\/\w+;base64,/, "");
      imageParts.push({
        inlineData: {
          mimeType: "image/png",
          data: maskImageData,
        },
      });
    }

    // Build request body for the image model
    const requestBody = {
      contents: [
        {
          parts: [
            ...imageParts,
            {
              text: args.maskImageBase64
                ? `I have provided a source image and a mask image (white areas indicate regions to modify). ${enhancedPrompt}`
                : `I have provided a reference image of a site. ${enhancedPrompt}`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.7,
        topP: 0.9,
        // No maxOutputTokens: Nano Banana 3 answers 400 "max_output_tokens is not supported for this model"
        // Enable image generation mode
        responseModalities: ["TEXT", "IMAGE"],
        // Without this the output matches the input size (a 512px upload came back 512px).
        imageConfig: { imageSize: IMAGE_OUTPUT_SIZE },
      },
    };

    // Retry, fallback model and plain-English errors live in the shared caller.
    // A reply only counts if the first candidate holds an image part.
    let reply: Awaited<ReturnType<typeof callGemini>>;
    try {
      reply = await callGemini({
        pair: MODELS.image,
        body: requestBody,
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

    // Extract the generated image and any text from the first candidate
    let generatedImageBase64: string | null = null;
    let responseText = "";
    for (const part of reply.json.candidates?.[0]?.content?.parts ?? []) {
      if (part.inlineData) {
        generatedImageBase64 = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
      } else if (part.text) {
        responseText = part.text;
      }
    }

    return {
      success: true,
      generatedImageBase64,
      enhancedPrompt,
      responseText,
      generationTimeMs: Date.now() - startTime,
      modelUsed: reply.modelUsed.id,
    };
  },
});
