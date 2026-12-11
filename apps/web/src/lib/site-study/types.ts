/** [longitude, latitude] */
export type LngLat = [number, number]

/** One lot's public city record. Lengths in feet, areas in square feet. */
export interface ParcelRecord {
  taxKey: string
  address: string
  zoning: string
  lotAreaSqFt: number | null
  /** Outer ring, closed (first point equals last), [lng, lat] */
  outline: LngLat[]
  existing: {
    storeys: number | null
    buildingAreaSqFt: number | null
    yearBuilt: number | null
    units: number | null
  }
  isCornerLot: boolean
  hasHistoricCode: boolean
  assessedLand: number | null
  assessedImprovements: number | null
}
