'use client'

import { useStudyLayers } from './useStudyLayers'

/** Mounts the study map layers. Must render under MapProvider (useStudyLayers calls useMap). */
export function StudyLayers(): null {
  useStudyLayers()
  return null
}
