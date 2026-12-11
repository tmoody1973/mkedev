import { edgesOf, toLngLat, type LocalFrame, type Pt } from '@/lib/site-study/geometry'
import type { Piece, Use } from '@/lib/site-study/pieces'

const METRES_PER_FOOT = 0.3048

// ponytail: hex values are mine (brief listed keys only); tune against the basemap in task 9.
export const STUDY_COLORS: Record<Use | 'existing' | 'envelope', string> = {
  homes: '#f59e0b',
  retail: '#0ea5e9',
  office: '#8b5cf6',
  existing: '#a8a29e',
  envelope: '#38bdf8',
}

export interface StudyFeatureProps {
  kind: 'envelope' | 'block'
  base: number
  height: number
  color: string
}

function closedRing(frame: LocalFrame, ring: Pt[]): GeoJSON.Position[] {
  const pts = ring.map((p) => toLngLat(frame, p) as GeoJSON.Position)
  return pts.length > 0 ? [...pts, pts[0]] : pts
}

function toFeature(
  frame: LocalFrame,
  piece: Piece,
  kind: StudyFeatureProps['kind'],
  color: string,
): GeoJSON.Feature<GeoJSON.Polygon, StudyFeatureProps> {
  return {
    type: 'Feature',
    properties: {
      kind,
      base: piece.base * METRES_PER_FOOT,
      height: piece.top * METRES_PER_FOOT,
      color,
    },
    geometry: { type: 'Polygon', coordinates: piece.rings.map((r) => closedRing(frame, r)) },
  }
}

function pieceColor(piece: Piece): string {
  return piece.origin === 'existing' ? STUDY_COLORS.existing : STUDY_COLORS[piece.use]
}

export function piecesToFeatureCollection(
  frame: LocalFrame,
  pieces: Piece[],
  envelope: Piece | null,
): GeoJSON.FeatureCollection<GeoJSON.Polygon, StudyFeatureProps> {
  const features = pieces.map((p) => toFeature(frame, p, 'block', pieceColor(p)))
  if (envelope) features.push(toFeature(frame, envelope, 'envelope', STUDY_COLORS.envelope))
  return { type: 'FeatureCollection', features }
}

export function frontEdgeLines(
  frame: LocalFrame,
  lot: Pt[],
  frontEdges: number[],
): GeoJSON.FeatureCollection<GeoJSON.LineString> {
  const edges = edgesOf(lot)
  const features = frontEdges.flatMap((i): GeoJSON.Feature<GeoJSON.LineString>[] => {
    const e = edges[i]
    if (!e) return []
    return [
      {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: [toLngLat(frame, e.a), toLngLat(frame, e.b)],
        },
      },
    ]
  })
  return { type: 'FeatureCollection', features }
}

export function lotOutline(frame: LocalFrame, lot: Pt[]): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  return {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [closedRing(frame, lot)] } },
    ],
  }
}
