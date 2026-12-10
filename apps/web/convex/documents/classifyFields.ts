// Pure helper (no "use node") so Vitest can import it. Gemini sometimes sends numbers where
// the updateStatus validator wants strings (e.g. lotSize: 4800).
export function toOptionalString(value: unknown): string | undefined {
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') return value
  return undefined
}

export interface CoercedStringFields {
  readonly projectAddress: string | undefined
  readonly proposedUse: string | undefined
  readonly buildingHeight: string | undefined
  readonly lotSize: string | undefined
}

export function coerceStringFields(data: Readonly<Record<string, unknown>>): CoercedStringFields {
  return {
    projectAddress: toOptionalString(data.projectAddress),
    proposedUse: toOptionalString(data.proposedUse),
    buildingHeight: toOptionalString(data.buildingHeight),
    lotSize: toOptionalString(data.lotSize),
  }
}
