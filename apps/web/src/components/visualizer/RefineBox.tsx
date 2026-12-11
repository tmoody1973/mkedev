'use client';

import { useCallback, useRef, useState, type ReactElement } from 'react';
import { useAction } from 'convex/react';
import { useVisualizerStore } from '@/stores';
import { aiErrorMessage } from '@/lib/aiErrorMessage';
import { api } from '../../../convex/_generated/api';

const MAX_CHARS = 300;

/** Change the chosen image by typing; each refine is one more step that can be undone. */
export function RefineBox(): ReactElement {
  const generatedImage = useVisualizerStore((s) => s.generatedImage);
  const stepCount = useVisualizerStore((s) => s.refineSteps.length);
  const pushRefine = useVisualizerStore((s) => s.pushRefine);
  const stepBackRefine = useVisualizerStore((s) => s.stepBackRefine);
  const refine = useAction(api.visualization.generate.refine);

  const [instruction, setInstruction] = useState('');
  const [isRefining, setIsRefining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const submit = useCallback(async (): Promise<void> => {
    const text = instruction.trim();
    if (inFlight.current || !text || !generatedImage) return;
    inFlight.current = true;
    setIsRefining(true);
    setError(null);
    try {
      const result = await refine({ imageBase64: generatedImage, instruction: text });
      if (!result.generatedImageBase64) {
        setError('No image came back. Try again.');
      } else {
        pushRefine(result.generatedImageBase64);
        setInstruction('');
      }
    } catch (err) {
      console.error('Refine error:', err);
      setError(aiErrorMessage(err));
    } finally {
      inFlight.current = false;
      setIsRefining(false);
    }
  }, [instruction, generatedImage, refine, pushRefine]);

  return (
    <div className="mb-4">
      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          value={instruction}
          maxLength={MAX_CHARS}
          disabled={isRefining}
          onChange={(e) => setInstruction(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void submit();
          }}
          placeholder={'Change it by typing, for example "make it brick" or "add trees"'}
          aria-label="Refine instruction"
          className="flex-1 min-w-[200px] px-3 py-2 text-sm bg-stone-50 dark:bg-stone-800 border-2 border-black dark:border-white rounded-lg focus:outline-none disabled:opacity-60"
        />
        <button
          type="button"
          onClick={() => void submit()}
          disabled={isRefining || !instruction.trim()}
          className="px-4 py-2 rounded-lg border-2 border-black bg-sky-500 text-white font-medium shadow-[4px_4px_0_black] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isRefining ? 'Refining…' : 'Refine'}
        </button>
        {stepCount > 1 && (
          <button
            type="button"
            onClick={stepBackRefine}
            disabled={isRefining}
            className="px-4 py-2 rounded-lg border-2 border-black bg-white dark:bg-stone-700 text-stone-700 dark:text-stone-300 font-medium shadow-[4px_4px_0_black] disabled:opacity-50"
          >
            Step back
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
