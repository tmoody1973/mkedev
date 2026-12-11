import { v, ConvexError } from "convex/values";
import { action, internalMutation, internalQuery } from "../_generated/server";
import { api, internal } from "../_generated/api";

// Height and setback limits for a zoning district, read from the Milwaukee zoning code
// (through the document-question action) and cached per district.

export interface DistrictStandards {
  maxHeight?: number;
  maxStories?: number;
  setbacks?: { front: number; side: number; rear: number };
  maxFAR?: number;
}

export interface LookupResult {
  code: string;
  standards: DistrictStandards;
  sources: string[];
  /** True when the lookup itself failed, as opposed to finding nothing. */
  failed?: boolean;
}

interface CachedRow {
  maxHeight?: number;
  maxStories?: number;
  setbacks?: unknown;
  maxFAR?: number;
  fetchedAt: number;
}

// Narrow view of the document-question reply (convex/ingestion/types.ts RAGResult).
interface DocAnswer {
  success: boolean;
  response?: { answer: string; citations: Array<{ sourceName: string }>; grounded?: boolean };
  error?: { message: string };
}

const EMPTY_RETRY_MS = 24 * 60 * 60 * 1000;
const MAX_SOURCES = 5;

export function normalizeDistrictCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  // Brackets are allowed: Milwaukee's downtown districts are written like C9F(A).
  return /^[A-Z][A-Z0-9()-]{1,9}$/.test(code) ? code : null;
}

/**
 * Numbers count only when the model cited a real document for them. Without
 * that, the answer is the model's own guess and is neither shown nor saved.
 */
export function standardsToKeep(
  parsed: DistrictStandards,
  sources: string[],
  grounded: boolean | undefined
): { standards: DistrictStandards; sources: string[] } {
  return grounded ? { standards: parsed, sources } : { standards: {}, sources: [] };
}

export function buildStandardsQuestion(code: string): string {
  return [
    `For zoning district ${code} in the Milwaukee Zoning Code (Chapter 295), what are:`,
    "- the maximum building height in feet",
    "- the maximum number of storeys",
    "- the minimum front, side and rear setbacks in feet",
    "- the maximum floor area ratio",
    "",
    "Reply with only a JSON object with the keys maxHeight, maxStories, frontSetback, sideSetback, rearSetback, maxFAR.",
    "Use null for any value the code does not state for this district. Do not guess.",
    "Values must be plain numbers. If the code gives a range, a percentage or a formula for a value, use null for it.",
  ].join("\n");
}

const FEET_STRING = /^\s*\d+(\.\d+)?\s*(ft\.?|feet|foot|')?\s*$/i;
const BARE_STRING = /^\s*\d+(\.\d+)?\s*$/;

// Finite numbers pass. Strings pass only when they are a plain number (with a foot unit
// when `feet`): "45-60", "1/2" or "20% of lot depth" must never become 45, 1 or 20.
function toNumber(value: unknown, feet: boolean): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value === "string" && (feet ? FEET_STRING : BARE_STRING).test(value)) return parseFloat(value);
  return undefined;
}

function inRange(value: unknown, feet: boolean, min: number, max: number, minExclusive: boolean): number | undefined {
  const n = toNumber(value, feet);
  if (n === undefined || n > max) return undefined;
  return (minExclusive ? n > min : n >= min) ? n : undefined;
}

function extractObject(text: string): Record<string, unknown> | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const parsed: unknown = JSON.parse(body.slice(start, end + 1));
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Tolerant reader for the model's reply. Never throws; unusable values are dropped. */
export function parseStandards(text: string): DistrictStandards {
  const obj = extractObject(text);
  if (!obj) return {};
  const out: DistrictStandards = {};
  const maxHeight = inRange(obj.maxHeight, true, 0, 1000, true);
  const maxStories = inRange(obj.maxStories, false, 0, 100, true);
  const maxFAR = inRange(obj.maxFAR, false, 0, 50, true);
  if (maxHeight !== undefined) out.maxHeight = maxHeight;
  if (maxStories !== undefined) out.maxStories = maxStories;
  if (maxFAR !== undefined) out.maxFAR = maxFAR;
  const front = inRange(obj.frontSetback, true, 0, 500, false);
  const side = inRange(obj.sideSetback, true, 0, 500, false);
  const rear = inRange(obj.rearSetback, true, 0, 500, false);
  if (front !== undefined && side !== undefined && rear !== undefined) {
    out.setbacks = { front, side, rear };
  }
  return out;
}

function hasNumbers(row: CachedRow): boolean {
  return (
    row.maxHeight !== undefined ||
    row.maxStories !== undefined ||
    row.setbacks !== undefined ||
    row.maxFAR !== undefined
  );
}

/** A cached row with numbers is kept; an empty one is retried after 24 hours. */
export function shouldRefetch(row: CachedRow | null, nowMs: number): boolean {
  if (!row) return true;
  if (hasNumbers(row)) return false;
  return nowMs - row.fetchedAt >= EMPTY_RETRY_MS;
}

export const getCached = internalQuery({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("districtStandards")
      .withIndex("by_code", (q) => q.eq("code", args.code))
      .first();
  },
});

export const save = internalMutation({
  args: {
    code: v.string(),
    maxHeight: v.optional(v.number()),
    maxStories: v.optional(v.number()),
    setbacks: v.optional(v.object({ front: v.number(), side: v.number(), rear: v.number() })),
    maxFAR: v.optional(v.number()),
    sources: v.array(v.string()),
  },
  handler: async (ctx, args): Promise<null> => {
    const row = { ...args, fetchedAt: Date.now() };
    const existing = await ctx.db
      .query("districtStandards")
      .withIndex("by_code", (q) => q.eq("code", args.code))
      .first();
    if (existing) await ctx.db.replace(existing._id, row);
    else await ctx.db.insert("districtStandards", row);
    return null;
  },
});

/** Height and setback limits for one district. Requires sign-in. */
export const lookup = action({
  args: { code: v.string() },
  handler: async (ctx, args): Promise<LookupResult> => {
    if (!(await ctx.auth.getUserIdentity())) {
      throw new ConvexError({ kind: "bad_key", message: "Please sign in to use the visualizer." });
    }
    const code = normalizeDistrictCode(args.code);
    if (!code) return { code: args.code, standards: {}, sources: [] };

    const cached = await ctx.runQuery(internal.visualization.districtStandards.getCached, { code });
    if (cached && !shouldRefetch(cached, Date.now())) {
      const { maxHeight, maxStories, setbacks, maxFAR } = cached;
      return {
        code,
        standards: {
          ...(maxHeight !== undefined && { maxHeight }),
          ...(maxStories !== undefined && { maxStories }),
          ...(setbacks !== undefined && { setbacks }),
          ...(maxFAR !== undefined && { maxFAR }),
        },
        sources: cached.sources,
      };
    }

    const answer: DocAnswer = await ctx.runAction(api.ingestion.ragV2.queryDocuments, {
      question: buildStandardsQuestion(code),
      category: "zoning-codes",
    });
    if (!answer.success || !answer.response) {
      console.error("District standards lookup failed:", code, answer.error?.message);
      return { code, standards: {}, sources: [], failed: true };
    }

    const cited = Array.from(new Set(answer.response.citations.map((c) => c.sourceName))).slice(0, MAX_SOURCES);
    const { standards, sources } = standardsToKeep(parseStandards(answer.response.answer), cited, answer.response.grounded);
    await ctx.runMutation(internal.visualization.districtStandards.save, { code, ...standards, sources });
    return { code, standards, sources };
  },
});
