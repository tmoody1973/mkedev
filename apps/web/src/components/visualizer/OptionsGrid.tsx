'use client';

import { useVisualizerStore } from '@/stores';
import { MODELS } from '@/../convex/lib/models';

/** Three render options, each shown as soon as it finishes. */
export function OptionsGrid(): React.ReactElement {
  const { options, chooseOption, setMode } = useVisualizerStore();
  const allFailed = options.length > 0 && options.every((o) => o.status === 'failed');

  return (
    <div className="h-full overflow-auto p-4 space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {options.map((slot, i) => (
          <div
            key={i}
            className="border-2 border-black dark:border-white shadow-[4px_4px_0_black] dark:shadow-[4px_4px_0_white] bg-white dark:bg-stone-900 p-3 space-y-3"
          >
            <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">{`Option ${i + 1}`}</h3>
            {slot.status === 'pending' && (
              <div className="aspect-video flex flex-col items-center justify-center gap-3 bg-stone-100 dark:bg-stone-800">
                <div className="animate-spin w-10 h-10 border-4 border-purple-500 border-t-transparent rounded-full" />
                <p className="text-sm text-stone-600 dark:text-stone-400">
                  {`Generating with ${MODELS.image.primary.label}…`}
                </p>
              </div>
            )}
            {slot.status === 'done' && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={slot.image} alt={`Option ${i + 1}`} className="w-full border-2 border-black dark:border-white" />
                <button
                  onClick={() => chooseOption(i)}
                  className="w-full px-3 py-2 text-sm font-bold text-white bg-sky-500 hover:bg-sky-600 border-2 border-black shadow-[4px_4px_0_black]"
                >
                  Use this one
                </button>
              </>
            )}
            {slot.status === 'failed' && (
              <p className="aspect-video flex items-center justify-center text-center text-sm p-3 bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300">
                {slot.message}
              </p>
            )}
          </div>
        ))}
      </div>
      {allFailed && (
        <div className="text-center">
          <button
            onClick={() => setMode('edit')}
            className="px-4 py-2 text-sm font-bold bg-amber-400 hover:bg-amber-500 border-2 border-black shadow-[4px_4px_0_black]"
          >
            Back to editing
          </button>
        </div>
      )}
      <p className="text-center text-sm text-stone-500 dark:text-stone-400">
        Options appear as they finish, usually within a minute.
      </p>
    </div>
  );
}
