'use client';

import { useEffect, useRef } from 'react';
import { useAction } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { useVisualizerStore } from '@/stores';

/**
 * Looks up the district's height and setback limits once per district per open
 * session, when the map layer did not supply any. Failures only log: the
 * visualizer works without the numbers.
 */
export function useDistrictStandards(): void {
  const lookup = useAction(api.visualization.districtStandards.lookup);
  const isOpen = useVisualizerStore((s) => s.isOpen);
  const district = useVisualizerStore((s) => s.zoningContext?.zoningDistrict);
  const hasNumbers = useVisualizerStore((s) => {
    const z = s.zoningContext;
    return Boolean(z && (z.maxHeight || z.maxStories || z.setbacks));
  });
  const attempted = useRef<Set<string>>(new Set());
  const pendingCode = useRef<string | null>(null); // code of the latest request still in flight

  useEffect(() => {
    const { applyDistrictStandards, setIsLoadingStandards } = useVisualizerStore.getState();

    if (!isOpen) {
      attempted.current = new Set();
      pendingCode.current = null;
      setIsLoadingStandards(false);
      return;
    }
    // The district moved on while a request was out: its answer will be ignored, so stop the spinner.
    if (pendingCode.current && pendingCode.current !== district) {
      pendingCode.current = null;
      setIsLoadingStandards(false);
    }
    if (!district || hasNumbers || attempted.current.has(district)) return;

    const code = district;
    attempted.current.add(code);
    pendingCode.current = code;
    setIsLoadingStandards(true);
    lookup({ code })
      .then((result) => applyDistrictStandards(code, result.standards, result.sources))
      .catch((error: unknown) => console.error('District standards lookup failed:', error))
      .finally(() => {
        if (pendingCode.current !== code) return; // not the latest request
        pendingCode.current = null;
        useVisualizerStore.getState().setIsLoadingStandards(false);
      });
  }, [isOpen, district, hasNumbers, lookup]);
}
