'use client';

import { useEffect, useRef } from 'react';
import { useAction } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { useVisualizerStore } from '@/stores';
import type { DistrictStandardsView } from '@/stores/visualizerStore';

type Entry = { standards: DistrictStandardsView; sources: string[] } | 'pending' | 'failed';

/**
 * Looks up the district's height and setback limits once per district per open
 * session, when the map layer did not supply any. A failure is logged and
 * flagged so the panel can say so: the visualizer works without the numbers.
 */
export function useDistrictStandards(): void {
  const lookup = useAction(api.visualization.districtStandards.lookup);
  const isOpen = useVisualizerStore((s) => s.isOpen);
  const district = useVisualizerStore((s) => s.zoningContext?.zoningDistrict);
  const hasNumbers = useVisualizerStore((s) => {
    const z = s.zoningContext;
    return Boolean(z && (z.maxHeight || z.maxStories || z.setbacks));
  });
  const results = useRef<Map<string, Entry>>(new Map()); // one paid lookup per code per open session
  const pendingCode = useRef<string | null>(null); // code of the latest request still in flight

  useEffect(() => {
    const { applyDistrictStandards, setIsLoadingStandards, setStandardsLookupFailed } = useVisualizerStore.getState();

    if (!isOpen) {
      results.current = new Map();
      pendingCode.current = null;
      setIsLoadingStandards(false);
      setStandardsLookupFailed(false);
      return;
    }
    // The district moved on while a request was out: its answer will be ignored, so stop the spinner.
    if (pendingCode.current && pendingCode.current !== district) {
      pendingCode.current = null;
      setIsLoadingStandards(false);
    }
    if (!district || hasNumbers) {
      setStandardsLookupFailed(false);
      return;
    }

    const code = district;
    const known = results.current.get(code);
    setStandardsLookupFailed(known === 'failed');
    if (known === 'pending' || known === 'failed') return;
    if (known) {
      // Re-selected after the context was rebuilt: re-apply the remembered answer, no network.
      applyDistrictStandards(code, known.standards, known.sources);
      return;
    }

    results.current.set(code, 'pending');
    pendingCode.current = code;
    setIsLoadingStandards(true);
    lookup({ code })
      .then((result) => {
        if (result.failed) {
          results.current.set(code, 'failed');
          if (pendingCode.current === code) useVisualizerStore.getState().setStandardsLookupFailed(true);
          return;
        }
        results.current.set(code, { standards: result.standards, sources: result.sources });
        useVisualizerStore.getState().applyDistrictStandards(code, result.standards, result.sources);
      })
      .catch((error: unknown) => {
        results.current.set(code, 'failed');
        if (pendingCode.current === code) useVisualizerStore.getState().setStandardsLookupFailed(true);
        console.error('District standards lookup failed:', error);
      })
      .finally(() => {
        if (pendingCode.current !== code) return; // not the latest request
        pendingCode.current = null;
        useVisualizerStore.getState().setIsLoadingStandards(false);
      });
  }, [isOpen, district, hasNumbers, lookup]);
}
