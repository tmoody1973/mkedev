'use client';

import type { ReactElement } from 'react';
import type { ZoningCheckView } from '@/stores/visualizerStore';

const FIT_LABEL: Record<ZoningCheckView['heightFits'], string> = {
  yes: 'Appears to fit',
  no: 'Appears not to fit',
  unclear: "Can't tell from this picture",
};

function Row({ label, value }: { label: string; value: string }): ReactElement {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <dt className="font-medium text-stone-600 dark:text-stone-400">{label}</dt>
      <dd className="text-stone-900 dark:text-stone-100">{value}</dd>
    </div>
  );
}

/** Conceptual zoning read of the chosen render. Not a zoning decision. */
export function ZoningCheckCard({
  check,
  isChecking,
}: {
  check: ZoningCheckView | null;
  isChecking: boolean;
}): ReactElement | null {
  if (!check && !isChecking) return null;

  return (
    <div className="p-3 bg-white dark:bg-stone-900 border-2 border-black dark:border-white rounded-lg shadow-[4px_4px_0_black] dark:shadow-[4px_4px_0_white]">
      {check ? (
        <>
          <dl className="space-y-1">
            <Row
              label="Estimated stories"
              value={check.estimatedStories === null ? "Can't tell" : `About ${check.estimatedStories}`}
            />
            <Row label="Height" value={FIT_LABEL[check.heightFits]} />
            <Row label="Setbacks" value={FIT_LABEL[check.setbacksFit]} />
          </dl>
          <p className="mt-2 text-sm text-stone-700 dark:text-stone-300">{check.summary}</p>
        </>
      ) : (
        <p className="text-sm text-stone-600 dark:text-stone-400">Reading the render against zoning…</p>
      )}
      <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
        A conceptual read of this picture, not a zoning decision.
      </p>
    </div>
  );
}
