"use node";

/**
 * Document Classification Action
 *
 * Uses Gemini 3 Flash with MINIMAL thinking to classify uploaded civic
 * documents into one of 10 types and extract structured data.
 * After classification, auto-triggers enrichment if an address is found.
 */

import { v } from "convex/values";
import { action } from "../_generated/server";
import { api } from "../_generated/api";
import { internal } from "../_generated/api";
import { MODELS } from "../lib/models";
import { coerceStringFields } from "./classifyFields";
import { GEMINI_USER_MESSAGES } from "../lib/geminiErrors";
import {
  callGemini,
  GeminiCallError,
  toConvexError,
  type GeminiResponseJson,
} from "../lib/geminiClient";

// =============================================================================
// Configuration
// =============================================================================

const RETRIES_PER_MODEL = 3;
const BASE_DELAY_MS = 2000;

// Document classification types
const DOCUMENT_TYPES = [
  "site_plan",
  "floor_plan",
  "elevation",
  "project_narrative",
  "variance_application",
  "conditional_use_application",
  "traffic_study",
  "environmental_assessment",
  "survey",
  "unknown",
] as const;

type DocumentType = (typeof DOCUMENT_TYPES)[number];

// =============================================================================
// Helpers
// =============================================================================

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

/**
 * Build the classification system instruction for Gemini.
 */
function buildClassificationPrompt(): string {
  return `You are a civic document classification expert for Milwaukee, Wisconsin.
Your task is to classify uploaded civic development documents and extract structured data.

## Document Types
Classify the document as one of:
- site_plan: Site layout showing building footprint, setbacks, parking, landscaping
- floor_plan: Interior layout showing rooms, dimensions, walls
- elevation: Building facade/side views showing height, materials, architectural features
- project_narrative: Written description of a proposed development project
- variance_application: Request to deviate from zoning standards
- conditional_use_application: Application for a conditional/special use permit
- traffic_study: Traffic impact analysis for a proposed development
- environmental_assessment: Environmental impact study or phase I/II report
- survey: Property boundary survey, ALTA survey, or topographic survey
- unknown: Cannot determine document type

## Output Format
Return a JSON object with this exact structure:
{
  "type": "<one of the document types above>",
  "confidence": <number between 0.0 and 1.0>,
  "summary": "<2-3 sentence summary of the document>",
  "extractedData": {
    "projectAddress": "<street address if found, or null>",
    "proposedUse": "<proposed land use if mentioned, or null>",
    "buildingHeight": "<building height as string if mentioned, or null>",
    "stories": <number of stories if mentioned, or null>,
    "unitCount": <number of dwelling/commercial units if mentioned, or null>,
    "squareFootage": <total square footage if mentioned, or null>,
    "parkingSpaces": <number of parking spaces if mentioned, or null>,
    "lotSize": "<lot size as string if mentioned, or null>"
  }
}

Rules:
- Be precise with the document type classification
- Only extract data that is explicitly stated in the document
- Use null for any field where the information is not clearly present
- The confidence score should reflect how certain you are about the classification
- For images (site plans, elevations, floor plans), look for title blocks, legends, and annotations
- For PDFs with text, scan for key terms, headers, and form fields`;
}

// =============================================================================
// Classification Action
// =============================================================================

/**
 * Classify an uploaded document using Gemini 3 Flash.
 * After classification, auto-triggers enrichment if a project address is found.
 */
export const classifyDocument = action({
  args: {
    documentId: v.id("uploadedDocuments"),
  },
  handler: async (ctx, args) => {
    const { documentId } = args;

    console.log("[classify] Starting classification for document:", documentId);

    // 1. Fetch document record
    const doc = await ctx.runQuery(api.documents.upload.get, { documentId });
    if (!doc) {
      throw new Error(`Document not found: ${documentId}`);
    }

    // 2. Get file URL from Convex storage
    const fileUrl = await ctx.storage.getUrl(doc.storageId);
    if (!fileUrl) {
      await ctx.runMutation(internal.documents.upload.updateStatus, {
        documentId,
        status: "error",
        errorMessage: "Could not retrieve file URL from storage",
      });
      throw new Error("Could not retrieve file URL from storage");
    }

    // 3. Update status to "classifying"
    await ctx.runMutation(internal.documents.upload.updateStatus, {
      documentId,
      status: "classifying",
    });

    const systemInstruction = buildClassificationPrompt();

    // Fetch file and send as inline base64 (works for both PDFs and images)
    const fileResponse = await fetch(fileUrl);
    if (!fileResponse.ok) {
      await ctx.runMutation(internal.documents.upload.updateStatus, {
        documentId,
        status: "error",
        errorMessage: `Failed to fetch file for classification: ${fileResponse.status}`,
      });
      throw new Error(`Failed to fetch file: ${fileResponse.status}`);
    }

    const fileBuffer = await fileResponse.arrayBuffer();
    const base64Data = Buffer.from(fileBuffer).toString("base64");

    const contentParts: Array<Record<string, unknown>> = [
      {
        inlineData: {
          mimeType: doc.mimeType,
          data: base64Data,
        },
      },
      {
        text: "Classify this document and extract structured data. Return JSON only.",
      },
    ];

    // 4. Call Gemini through the shared caller (retry, fallback, plain errors)
    const requestBody = {
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        {
          parts: contentParts,
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.2,
        maxOutputTokens: 2048,
      },
    };

    let responseText: string;
    try {
      const { json } = await callGemini({
        pair: MODELS.bulk,
        body: requestBody,
        thinking: "MINIMAL",
        retriesPerModel: RETRIES_PER_MODEL,
        baseDelayMs: BASE_DELAY_MS,
        // The old loop also retried on empty text and on text that is not a JSON object
        accept: (reply) => isJsonObjectText(extractText(reply)),
      });
      responseText = extractText(json);
    } catch (error) {
      if (error instanceof GeminiCallError) {
        console.error("[classify] Gemini call failed:", error.failure.detail);
      } else {
        console.error("[classify] Unexpected error during Gemini call:", error);
      }
      await ctx.runMutation(internal.documents.upload.updateStatus, {
        documentId,
        status: "error",
        errorMessage:
          error instanceof GeminiCallError
            ? error.failure.userMessage
            : GEMINI_USER_MESSAGES.unknown,
      });
      throw toConvexError(error);
    }

    let classificationResult: {
      type: DocumentType;
      confidence: number;
      summary: string;
      extractedData: {
        projectAddress?: string;
        proposedUse?: string;
        buildingHeight?: string;
        stories?: number;
        unitCount?: number;
        squareFootage?: number;
        parkingSpaces?: number;
        lotSize?: string;
      };
    };
    try {
      // 5. Parse and validate JSON response (accept() already proved it parses)
      const classification: {
        type: DocumentType;
        confidence: number;
        summary: string;
        extractedData: {
          projectAddress?: string | null;
          proposedUse?: string | null;
          buildingHeight?: string | null;
          stories?: number | null;
          unitCount?: number | null;
          squareFootage?: number | null;
          parkingSpaces?: number | null;
          lotSize?: string | null;
        };
      } = JSON.parse(responseText);


      // Validate document type
      if (!DOCUMENT_TYPES.includes(classification.type)) {
        classification.type = "unknown";
      }

      // Clamp confidence to 0-1
      classification.confidence = Math.max(
        0,
        Math.min(1, classification.confidence ?? 0.5)
      );

      // Ensure summary exists
      if (!classification.summary) {
        classification.summary = "Document classification completed.";
      }

      // Ensure extractedData exists
      if (!classification.extractedData) {
        classification.extractedData = {};
      }

      // Helper: parse a numeric value from a possibly string field
      const parseNumeric = (val: unknown): number | undefined => {
        if (val == null) return undefined;
        if (typeof val === "number") return val;
        if (typeof val === "string") {
          const num = parseFloat(val.replace(/[^0-9.]/g, ""));
          return isNaN(num) ? undefined : num;
        }
        return undefined;
      };

      // Normalize null values to undefined for Convex compatibility
      // Numeric fields are parsed from strings (Gemini may return "2,900 SF")
      const strings = coerceStringFields(classification.extractedData);
      const extractedData = {
        ...strings,
        stories: parseNumeric(classification.extractedData.stories),
        unitCount: parseNumeric(classification.extractedData.unitCount),
        squareFootage: parseNumeric(classification.extractedData.squareFootage),
        parkingSpaces: parseNumeric(classification.extractedData.parkingSpaces),
      };

      classificationResult = {
        type: classification.type,
        confidence: classification.confidence,
        summary: classification.summary,
        extractedData,
      };

      console.log(
        `[classify] Classification complete: type=${classificationResult.type}, confidence=${classificationResult.confidence}`
      );

      // 6. Update document with classification and status "classified"
      await ctx.runMutation(internal.documents.upload.updateStatus, {
        documentId,
        status: "classified",
        classification: classificationResult,
      });
    } catch (err) {
      console.error("[classify] post-processing failed:", err);
      await ctx.runMutation(internal.documents.upload.updateStatus, {
        documentId,
        status: "error",
        errorMessage: GEMINI_USER_MESSAGES.unknown,
      });
      throw toConvexError(err);
    }

    // 7. Auto-trigger enrichment if an address was found (Task 3.3)
    if (classificationResult.extractedData.projectAddress) {
      console.log(
        `[classify] Address found: "${classificationResult.extractedData.projectAddress}", auto-triggering enrichment`
      );
      try {
        await ctx.runAction(
          api.documents.enrich.enrichDocument,
          { documentId }
        );
      } catch (enrichError) {
        // Enrichment failure should not fail the classification
        console.error(
          "[classify] Enrichment failed (non-fatal):",
          enrichError
        );
      }
    } else {
      console.log(
        "[classify] No address found in document, skipping enrichment. UI will prompt user."
      );
    }

    return classificationResult;
  },
});
