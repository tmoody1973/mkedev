'use client';

import { useCallback, useRef, useState } from 'react';
import { Camera, Upload, X, Map as MapIcon, Loader2, Eye } from 'lucide-react';
import { useVisualizerStore } from '@/stores';
import { fitImage } from '@/lib/visualizer/fitImage';
import { lookupMapContext } from '@/lib/visualizer/mapContext';

export interface ImageCaptureProps {
  onRequestStreetView?: () => void;
  streetViewDisabledReason?: string;
}

const BIG_BUTTON =
  `flex-1 flex flex-col items-center gap-2 p-4 bg-white dark:bg-stone-800
  rounded-xl border-2 border-black dark:border-stone-600
  shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] dark:shadow-[4px_4px_0px_0px_rgba(255,255,255,0.1)]
  hover:translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]
  active:translate-y-2 active:shadow-none
  disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0
  disabled:hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]
  transition-all duration-100 font-bold text-stone-900 dark:text-stone-100`;

/**
 * ImageCapture - the visualizer's first screen: start from the map view,
 * Street View, or an uploaded photo.
 */
export function ImageCapture({ onRequestStreetView, streetViewDisabledReason }: ImageCaptureProps = {}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const {
    addScreenshot,
    screenshots,
    selectScreenshot,
    removeScreenshot,
    pendingMapCapture,
    pendingMapCenter,
    address,
    zoningContext,
  } = useVisualizerStore();

  // Map view: fit the pending capture, look up address and zoning, open the editor
  const handleMapView = useCallback(async () => {
    if (!pendingMapCapture) return;
    setError(null);
    setIsBusy(true);
    try {
      const fitted = await fitImage(pendingMapCapture);
      const context = pendingMapCenter
        ? await lookupMapContext(pendingMapCenter[0], pendingMapCenter[1])
        : {};
      const id = addScreenshot(fitted, {
        sourceType: 'map',
        ...context,
        coordinates: pendingMapCenter ?? undefined,
      });
      selectScreenshot(id);
    } catch (err) {
      console.error('Map capture failed:', err);
      setError(err instanceof Error ? err.message : 'That image could not be read. Try a different file.');
    } finally {
      setIsBusy(false);
    }
  }, [pendingMapCapture, pendingMapCenter, addScreenshot, selectScreenshot]);

  // Upload: same type and size checks as before, then fit to 2048 px JPEG
  const handleFileUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const input = e.target;
      const file = input.files?.[0];
      if (!file) return;
      setError(null);

      const validTypes = ['image/png', 'image/jpeg', 'image/webp'];
      if (!validTypes.includes(file.type)) {
        setError('Please upload a PNG, JPG, or WebP image.');
        input.value = '';
        return;
      }
      if (file.size > 4 * 1024 * 1024) {
        setError('Image must be less than 4MB.');
        input.value = '';
        return;
      }

      setIsBusy(true);
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(new Error('That image could not be read. Try a different file.'));
          reader.readAsDataURL(file);
        });
        const fitted = await fitImage(dataUrl);
        const id = addScreenshot(fitted, { sourceType: 'upload' });
        selectScreenshot(id);
      } catch (err) {
        console.error('Upload failed:', err);
        setError(err instanceof Error ? err.message : 'That image could not be read. Try a different file.');
      } finally {
        setIsBusy(false);
        input.value = '';
      }
    },
    [addScreenshot, selectScreenshot]
  );

  const handleRemoveScreenshot = useCallback(
    (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      removeScreenshot(id);
    },
    [removeScreenshot]
  );

  const formatTime = (timestamp: number) =>
    new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const summary = address
    ? [
        address,
        zoningContext?.zoningDistrict,
        zoningContext?.maxHeight !== undefined ? `max ${zoningContext.maxHeight} ft` : undefined,
      ]
        .filter(Boolean)
        .join(' · ')
    : null;

  return (
    <div className="h-full flex flex-col overflow-hidden bg-stone-50 dark:bg-stone-900">
      <div className="p-6 text-center border-b-2 border-stone-200 dark:border-stone-700">
        <h2 className="text-2xl font-bold font-head text-stone-900 dark:text-stone-100">Choose a site</h2>
        {summary && <p className="text-stone-600 dark:text-stone-400 mt-1">{summary}</p>}
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        <div>
          <div className="flex gap-4">
            <button
              type="button"
              onClick={handleMapView}
              disabled={!pendingMapCapture || isBusy}
              title={pendingMapCapture ? undefined : 'Open the visualizer from the map to capture it.'}
              className={BIG_BUTTON}
            >
              {isBusy && pendingMapCapture ? <Loader2 className="w-6 h-6 animate-spin" /> : <MapIcon className="w-6 h-6" />}
              Map view
            </button>
            <button
              type="button"
              onClick={onRequestStreetView}
              disabled={!!streetViewDisabledReason || !onRequestStreetView}
              className={BIG_BUTTON}
            >
              <Eye className="w-6 h-6" />
              Street View
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isBusy}
              className={BIG_BUTTON}
            >
              <Upload className="w-6 h-6" />
              Upload
            </button>
          </div>
          <p className="mt-3 text-xs text-stone-500 dark:text-stone-400">
            Street View or a photo gives the most realistic result. Map view is best for massing from above.
          </p>
          {streetViewDisabledReason && (
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">{streetViewDisabledReason}</p>
          )}
          {error && (
            <p role="alert" className="mt-3 text-sm font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleFileUpload}
          className="hidden"
          aria-label="Upload image file"
        />

        {screenshots.length > 0 && (
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Camera className="w-5 h-5 text-purple-500" />
              <h3 className="font-bold text-stone-900 dark:text-stone-100">
                Recent captures ({screenshots.length})
              </h3>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {screenshots.map((screenshot) => (
                <div key={screenshot.id} className="group relative aspect-video">
                  <button
                    type="button"
                    onClick={() => selectScreenshot(screenshot.id)}
                    className="w-full h-full rounded-lg overflow-hidden border-2 border-stone-300 dark:border-stone-600
                      hover:border-purple-500 hover:shadow-[4px_4px_0px_0px_rgba(147,51,234,0.5)]
                      transition-all duration-100"
                  >
                    <img
                      src={screenshot.image}
                      alt={screenshot.address || 'Map screenshot'}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                      <div className="absolute bottom-2 left-2 right-2 text-left">
                        <p className="text-white text-xs font-medium truncate">
                          {screenshot.address || 'Map view'}
                        </p>
                        <p className="text-white/70 text-xs">{formatTime(screenshot.timestamp)}</p>
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleRemoveScreenshot(e, screenshot.id)}
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-red-500 text-white
                      flex items-center justify-center opacity-0 group-hover:opacity-100
                      hover:bg-red-600 transition-opacity"
                    aria-label="Remove screenshot"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="bg-stone-100 dark:bg-stone-800 rounded-xl p-4 border-2 border-stone-300 dark:border-stone-600">
          <h4 className="font-bold text-sm text-stone-700 dark:text-stone-300 mb-2">Tips for best results:</h4>
          <ul className="text-sm text-stone-600 dark:text-stone-400 space-y-1 list-disc list-inside">
            <li>Use clear, well-lit images of the site</li>
            <li>Include the surrounding context for realistic blending</li>
            <li>Paint a mask over the area you want to modify</li>
            <li>Be specific in your prompt about what to add</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
