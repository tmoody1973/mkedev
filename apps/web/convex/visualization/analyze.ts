"use node";

import { v } from "convex/values";
import { action } from "../_generated/server";
import { MODELS } from "../lib/models";
import {
  callGemini,
  toConvexError,
  GeminiCallError,
  type GeminiAttemptInfo,
  type GeminiResponseJson,
} from "../lib/geminiClient";
import { createTraceManager } from "../lib/opik";

// =============================================================================
// Site Analysis - Gemini 4 Neon Multimodal
// =============================================================================

const RETRIES_PER_MODEL = 3;


// Reuse zoningContext validator shape from generate.ts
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
    lotSizeSqFt: v.optional(v.number()),
    lotDimensions: v.optional(
      v.object({
        width: v.number(),
        depth: v.number(),
      })
    ),
  })
);

/**
 * Build the site analysis system instruction.
 * Tells Gemini how to analyze a site photo and return structured JSON.
 */
function buildAnalysisSystemInstruction(
  userQuestion?: string,
  zoningContext?: {
    zoningDistrict?: string;
    zoningCategory?: string;
    maxHeight?: number;
    maxStories?: number;
    neighborhood?: string;
    overlayZones?: string[];
    historicDistrict?: boolean;
    lotSizeSqFt?: number;
  }
): string {
  const parts: string[] = [];

  parts.push("You are a site analysis expert for Milwaukee, WI.");
  parts.push("Analyze the provided site photo and return a structured JSON assessment.");
  parts.push("");
  parts.push("Return ONLY valid JSON with this exact structure:");
  parts.push("{");
  parts.push('  "siteDescription": {');
  parts.push('    "lotCharacteristics": "string - describe lot size, shape, frontage",');
  parts.push('    "existingConditions": "string - current state (vacant, building, parking, etc)",');
  parts.push('    "topography": "string - grade, slope, drainage observations",');
  parts.push('    "vegetation": "string - trees, landscaping, green space"');
  parts.push("  },");
  parts.push('  "contextAnalysis": {');
  parts.push('    "adjacentBuildings": "string - describe neighboring structures",');
  parts.push('    "neighborhoodCharacter": "string - architectural style, density, era",');
  parts.push('    "streetType": "string - residential, arterial, commercial corridor",');
  parts.push('    "pedestrianEnvironment": "string - sidewalks, crossings, transit access"');
  parts.push("  },");
  parts.push('  "developmentPotential": {');
  parts.push('    "suitableUses": ["string array of appropriate development types"],');
  parts.push('    "estimatedCapacity": "string - rough estimate of buildable area or units",');
  parts.push('    "designConsiderations": ["string array of design factors to consider"],');
  parts.push('    "challenges": ["string array of development challenges"],');
  parts.push('    "opportunities": ["string array of development opportunities"]');
  parts.push("  },");
  parts.push('  "questionsToInvestigate": ["string array of 3-5 follow-up questions for deeper analysis"]');
  parts.push("}");

  if (zoningContext) {
    parts.push("");
    parts.push("ZONING CONTEXT (use this to inform your analysis):");
    if (zoningContext.zoningDistrict) {
      parts.push(`- Zoning District: ${zoningContext.zoningDistrict}${zoningContext.zoningCategory ? ` (${zoningContext.zoningCategory})` : ""}`);
    }
    if (zoningContext.maxHeight) {
      parts.push(`- Max Height: ${zoningContext.maxHeight} feet`);
    }
    if (zoningContext.maxStories) {
      parts.push(`- Max Stories: ${zoningContext.maxStories}`);
    }
    if (zoningContext.neighborhood) {
      parts.push(`- Neighborhood: ${zoningContext.neighborhood}`);
    }
    if (zoningContext.overlayZones && zoningContext.overlayZones.length > 0) {
      parts.push(`- Overlay Zones: ${zoningContext.overlayZones.join(", ")}`);
    }
    if (zoningContext.historicDistrict) {
      parts.push("- Historic District: Yes");
    }
    if (zoningContext.lotSizeSqFt) {
      parts.push(`- Lot Size: ${zoningContext.lotSizeSqFt.toLocaleString()} sq ft`);
    }
  }

  if (userQuestion) {
    parts.push("");
    parts.push(`USER QUESTION (address this specifically in your analysis): ${userQuestion}`);
  }

  return parts.join("\n");
}

/**
 * Analyze a site photo using Gemini 3 Flash multimodal.
 * Returns structured JSON with site description, context analysis,
 * development potential, and follow-up questions.
 */
export const analyzeSite = action({
  args: {
    imageStorageId: v.id("_storage"),
    userQuestion: v.optional(v.string()),
    zoningContext: zoningContextValidator,
  },
  handler: async (ctx, args) => {
    console.log("[visualization/analyze] Starting site analysis...");
    console.log("[visualization/analyze] Image storage ID:", args.imageStorageId);
    console.log("[visualization/analyze] User question:", args.userQuestion);

    const startTime = Date.now();

    // Get the image URL from Convex storage
    const imageUrl = await ctx.storage.getUrl(args.imageStorageId);
    if (!imageUrl) {
      throw new Error("Image not found in storage");
    }

    // Fetch the image data to send inline to Gemini
    const imageResponse = await fetch(imageUrl);
    if (!imageResponse.ok) {
      throw new Error(`Failed to fetch image: ${imageResponse.status}`);
    }
    const imageBuffer = await imageResponse.arrayBuffer();
    const imageBase64 = Buffer.from(imageBuffer).toString("base64");

    // Determine MIME type from response headers
    const contentType = imageResponse.headers.get("content-type") || "image/jpeg";

    // Build system instruction
    const systemInstruction = buildAnalysisSystemInstruction(
      args.userQuestion,
      args.zoningContext
    );

    // Build request body for Gemini multimodal
    const requestBody = {
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        {
          parts: [
            {
              inlineData: {
                mimeType: contentType,
                data: imageBase64,
              },
            },
            {
              text: args.userQuestion
                ? `Analyze this site photo. ${args.userQuestion}`
                : "Analyze this site photo for development potential in Milwaukee, WI.",
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.4,
        topP: 0.9,
        maxOutputTokens: 8192,
        responseMimeType: "application/json",
      },
    };

    // Trace the call (no-op until the Opik stub is replaced)
    const tracer = createTraceManager();
    tracer.startTrace({
      name: "site-analysis",
      input: {
        hasUserQuestion: !!args.userQuestion,
        hasZoningContext: !!args.zoningContext,
      },
      tags: ["site-analysis", "gemini", "milwaukee"],
    });
    const spanId = tracer.startSpan({
      name: "llm-call",
      input: { model: MODELS.reasoning.primary.id },
      metadata: { temperature: 0.4 },
    });
    const attempts: GeminiAttemptInfo[] = [];

    // Retry, fallback model and plain-English errors live in the shared caller.
    // A reply only counts if its text parses to a JSON object.
    let reply: Awaited<ReturnType<typeof callGemini>>;
    try {
      reply = await callGemini({
        pair: MODELS.reasoning,
        body: requestBody,
        thinking: "MEDIUM",
        retriesPerModel: RETRIES_PER_MODEL,
        accept: (json: GeminiResponseJson) => isJsonObjectText(extractText(json)),
        onAttempt: (info) => {
          attempts.push(info);
        },
      });
    } catch (error) {
      tracer.endSpan(spanId, {
        output: {
          error: error instanceof Error ? error.message : "Unknown error",
          attempts,
        },
      });
      await tracer.endTrace({
        error: error instanceof Error ? error.message : String(error),
        success: false,
      });
      if (error instanceof GeminiCallError) {
        console.error(error.failure.detail);
      } else {
        console.error(error);
      }
      throw toConvexError(error);
    }

    const modelUsed = reply.modelUsed.id;
    tracer.endSpan(spanId, {
      output: { modelUsed, attempts },
      model: modelUsed,
      provider: "google",
    });

    // accept() already proved the text parses to a JSON object
    const analysisResult = JSON.parse(extractText(reply.json)) as AnalysisJson;
    const analysisTimeMs = Date.now() - startTime;

    // Ensure all required fields exist with defaults
    const result = {
      siteDescription: {
        lotCharacteristics:
          analysisResult.siteDescription?.lotCharacteristics || "",
        existingConditions:
          analysisResult.siteDescription?.existingConditions || "",
        topography: analysisResult.siteDescription?.topography || "",
        vegetation: analysisResult.siteDescription?.vegetation || "",
      },
      contextAnalysis: {
        adjacentBuildings:
          analysisResult.contextAnalysis?.adjacentBuildings || "",
        neighborhoodCharacter:
          analysisResult.contextAnalysis?.neighborhoodCharacter || "",
        streetType: analysisResult.contextAnalysis?.streetType || "",
        pedestrianEnvironment:
          analysisResult.contextAnalysis?.pedestrianEnvironment || "",
      },
      developmentPotential: {
        suitableUses:
          analysisResult.developmentPotential?.suitableUses || [],
        estimatedCapacity:
          analysisResult.developmentPotential?.estimatedCapacity || "",
        designConsiderations:
          analysisResult.developmentPotential?.designConsiderations || [],
        challenges:
          analysisResult.developmentPotential?.challenges || [],
        opportunities:
          analysisResult.developmentPotential?.opportunities || [],
      },
      questionsToInvestigate:
        analysisResult.questionsToInvestigate || [],
      analysisTimeMs,
      modelUsed,
    };

    await tracer.endTrace({ success: true, modelUsed, analysisTimeMs });

    return result;
  },
});


// =============================================================================
// Reply helpers
// =============================================================================

/** The fields of the model's JSON that the result below reads. */
interface AnalysisJson {
  siteDescription?: { lotCharacteristics?: string; existingConditions?: string; topography?: string; vegetation?: string };
  contextAnalysis?: { adjacentBuildings?: string; neighborhoodCharacter?: string; streetType?: string; pedestrianEnvironment?: string };
  developmentPotential?: {
    suitableUses?: string[];
    estimatedCapacity?: string;
    designConsiderations?: string[];
    challenges?: string[];
    opportunities?: string[];
  };
  questionsToInvestigate?: string[];
}

/** Join the text parts of the first candidate. */
function extractText(json: GeminiResponseJson): string {
  return (
    json.candidates?.[0]?.content?.parts
      ?.filter((p) => p.text)
      .map((p) => p.text)
      .join("") ?? ""
  );
}

/** True when the text parses to a JSON object (not empty, not null). */
function isJsonObjectText(text: string): boolean {
  if (!text) return false;
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null;
  } catch {
    return false;
  }
}
