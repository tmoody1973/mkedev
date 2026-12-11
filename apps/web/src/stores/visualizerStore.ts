import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

// =============================================================================
// Site Visualizer Store - Zustand state management for AI visualization
// =============================================================================

export type VisualizerMode = 'idle' | 'capture' | 'edit' | 'generate' | 'result' | 'gallery';
export type ToolType = 'brush' | 'eraser';

export interface ZoningContext {
  zoningDistrict?: string;
  zoningCategory?: string;
  maxHeight?: number;
  maxStories?: number;
  setbacks?: {
    front: number;
    side: number;
    rear: number;
  };
  maxFAR?: number;
  overlayZones?: string[];
  historicDistrict?: boolean;
  neighborhood?: string;
  // Lot dimensions for scale accuracy
  lotSizeSqFt?: number;
  lotDimensions?: {
    width: number;  // feet
    depth: number;  // feet
  };
}

export interface HistoryEntry {
  sourceImage: string;
  maskImage?: string;
  prompt?: string;
  generatedImage?: string;
  timestamp: number;
}

export type ScreenshotSourceType = 'map' | 'street_view' | 'upload';

export interface ScreenshotEntry {
  id: string;
  image: string;
  address?: string;
  zoneCode?: string;
  coordinates?: [number, number];
  sourceType?: ScreenshotSourceType;
  zoneCategory?: string;
  timestamp: number;
}

export interface VisualizationEntry {
  id: string;
  sourceImage: string;
  generatedImage: string;
  maskImage?: string;
  prompt: string;
  address?: string;
  zoneCode?: string;
  coordinates?: [number, number];
  sourceType?: ScreenshotSourceType;
  timestamp: number;
}

/**
 * Site analysis result shape matching the return from analyzeSite action.
 */
export interface SiteAnalysisResult {
  siteDescription: {
    lotCharacteristics: string;
    existingConditions: string;
    topography: string;
    vegetation: string;
  };
  contextAnalysis: {
    adjacentBuildings: string;
    neighborhoodCharacter: string;
    streetType: string;
    pedestrianEnvironment: string;
  };
  developmentPotential: {
    suitableUses: string[];
    estimatedCapacity: string;
    designConsiderations: string[];
    challenges: string[];
    opportunities: string[];
  };
  questionsToInvestigate: string[];
  analysisTimeMs?: number;
  modelUsed?: string;
}

/** One of the parallel render options: waiting, finished with an image, or failed. */
export type OptionSlot =
  | { status: 'pending' }
  | { status: 'done'; image: string }
  | { status: 'failed'; message: string };

/** Result of the conceptual zoning check on a render. */
export interface ZoningCheckView {
  estimatedStories: number | null;
  heightFits: 'yes' | 'no' | 'unclear';
  setbacksFit: 'yes' | 'no' | 'unclear';
  summary: string;
}

/** Height and setback limits looked up from the zoning code for one district. */
export interface DistrictStandardsView {
  maxHeight?: number;
  maxStories?: number;
  setbacks?: { front: number; side: number; rear: number };
  maxFAR?: number;
}

export interface VisualizerState {
  // Modal state
  isOpen: boolean;
  mode: VisualizerMode;

  // Image state
  sourceImage: string | null;
  maskImage: string | null;
  generatedImage: string | null;

  // Parcel context
  parcelId: string | null;
  address: string | null;
  coordinates: [number, number] | null;
  zoningContext: ZoningContext | null;
  sourceType: ScreenshotSourceType | null;

  // Canvas/editing state
  activeTool: ToolType;
  brushSize: number;
  isDrawing: boolean;

  // Zoom/pan state for canvas
  zoomLevel: number;
  panOffset: { x: number; y: number };

  // Generation state
  prompt: string;
  isGenerating: boolean;
  generationProgress: number;
  generationError: string | null;

  // History for undo/redo
  history: HistoryEntry[];
  historyIndex: number;

  // Screenshot gallery
  screenshots: ScreenshotEntry[];

  // Visualization gallery (completed generations)
  visualizations: VisualizationEntry[];

  // Render options, refine steps and zoning check
  options: OptionSlot[];
  optionsRunId: number;
  refineSteps: string[]; // images, oldest first
  zoningCheck: ZoningCheckView | null;
  isCheckingZoning: boolean;
  pendingMapCapture: string | null;
  pendingMapCenter: [number, number] | null;

  // District standards looked up from the zoning code
  zoningSources: string[];
  isLoadingStandards: boolean;
  /** The last district lookup failed (as opposed to finding nothing). */
  standardsLookupFailed: boolean;

  // Analyze mode state
  analyzeMode: boolean;
  analysisResult: SiteAnalysisResult | null;
  isAnalyzing: boolean;
  analysisError: string | null;

  // Actions
  openVisualizer: (mode?: 'capture' | 'edit') => void;
  closeVisualizer: () => void;
  setMode: (mode: VisualizerMode) => void;

  // Image actions
  setSourceImage: (image: string, parcelContext?: {
    parcelId?: string;
    address?: string;
    coordinates?: [number, number];
  }) => void;
  setMaskImage: (mask: string | null) => void;
  setGeneratedImage: (image: string | null) => void;
  clearImages: () => void;

  // Parcel context actions
  setParcelContext: (context: {
    parcelId?: string;
    address?: string;
    coordinates?: [number, number];
  }) => void;
  setZoningContext: (zoning: ZoningContext | null) => void;
  applyDistrictStandards: (code: string, standards: DistrictStandardsView, sources: string[]) => void;
  setIsLoadingStandards: (b: boolean) => void;
  setStandardsLookupFailed: (b: boolean) => void;

  // Canvas actions
  setActiveTool: (tool: ToolType) => void;
  setBrushSize: (size: number) => void;
  setIsDrawing: (drawing: boolean) => void;
  clearMask: () => void;

  // Zoom/pan actions
  setZoomLevel: (zoom: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  setPanOffset: (offset: { x: number; y: number }) => void;

  // Generation actions
  setPrompt: (prompt: string) => void;
  setIsGenerating: (generating: boolean) => void;
  setGenerationProgress: (progress: number) => void;
  setGenerationError: (error: string | null) => void;

  // History actions
  addToHistory: (entry: Omit<HistoryEntry, 'timestamp'>) => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  // Option / refine / zoning-check actions
  startOptions: (count: number) => number;
  setOption: (index: number, slot: OptionSlot, runId: number) => void;
  finishOptions: (runId: number) => void;
  chooseOption: (index: number) => void;
  pushRefine: (image: string) => void;
  /** Like pushRefine, but only if the current image is still `fromImage`. Returns whether it pushed. */
  pushRefineFrom: (fromImage: string, image: string) => boolean;
  stepBackRefine: () => void;
  setZoningCheck: (v: ZoningCheckView | null) => void;
  setIsCheckingZoning: (b: boolean) => void;
  setPendingMapCapture: (image: string | null, center?: [number, number] | null) => void;

  // Screenshot gallery actions
  addScreenshot: (image: string, context?: { address?: string; zoneCode?: string; zoneCategory?: string; coordinates?: [number, number]; sourceType?: ScreenshotSourceType }) => string;
  removeScreenshot: (id: string) => void;
  selectScreenshot: (id: string) => void;
  clearScreenshots: () => void;

  // Visualization gallery actions
  saveVisualization: () => void;
  removeVisualization: (id: string) => void;
  loadVisualization: (id: string) => void;
  clearVisualizations: () => void;

  // Analyze mode actions
  setAnalyzeMode: (enabled: boolean) => void;
  setAnalysisResult: (result: SiteAnalysisResult | null) => void;
  setIsAnalyzing: (analyzing: boolean) => void;
  setAnalysisError: (error: string | null) => void;

  // Reset
  reset: () => void;
}

const initialState = {
  isOpen: false,
  mode: 'idle' as VisualizerMode,
  sourceImage: null,
  maskImage: null,
  generatedImage: null,
  parcelId: null,
  address: null,
  coordinates: null,
  zoningContext: null,
  sourceType: null as ScreenshotSourceType | null,
  activeTool: 'brush' as ToolType,
  brushSize: 20,
  isDrawing: false,
  zoomLevel: 1,
  panOffset: { x: 0, y: 0 },
  prompt: '',
  isGenerating: false,
  generationProgress: 0,
  generationError: null,
  history: [],
  historyIndex: -1,
  screenshots: [] as ScreenshotEntry[],
  visualizations: [] as VisualizationEntry[],
  options: [] as OptionSlot[],
  optionsRunId: 0,
  refineSteps: [] as string[],
  zoningCheck: null as ZoningCheckView | null,
  isCheckingZoning: false,
  pendingMapCapture: null as string | null,
  pendingMapCenter: null as [number, number] | null,
  zoningSources: [] as string[],
  isLoadingStandards: false,
  standardsLookupFailed: false,
  analyzeMode: false,
  analysisResult: null as SiteAnalysisResult | null,
  isAnalyzing: false,
  analysisError: null as string | null,
};

export const useVisualizerStore = create<VisualizerState>()(
  persist(
    (set, get) => ({
      ...initialState,

      // Modal actions
      // Always 'capture' unless the caller asks for 'edit' AND a source image is set.
      // The mode is never inferred from leftover state (Escape closes without reset()).
      openVisualizer: (mode) => set((state) => ({
        isOpen: true,
        mode: mode === 'edit' && state.sourceImage ? 'edit' : 'capture',
      })),
      closeVisualizer: () => set({ isOpen: false, mode: 'idle' }),
      setMode: (mode) => set({ mode }),

      // Image actions
      setSourceImage: (image, parcelContext) => set({
        sourceImage: image,
        maskImage: null, // a mask belongs to one picture; callers that want one set it after
        mode: 'edit',
        ...(parcelContext?.parcelId && { parcelId: parcelContext.parcelId }),
        ...(parcelContext?.address && { address: parcelContext.address }),
        ...(parcelContext?.coordinates && { coordinates: parcelContext.coordinates }),
      }),

      setMaskImage: (mask) => set({ maskImage: mask }),
      setGeneratedImage: (image) => set({
        generatedImage: image,
        refineSteps: image ? [image] : [],
        zoningCheck: null,
        isCheckingZoning: false,
        mode: image ? 'result' : get().mode,
      }),

      clearImages: () => set({
        sourceImage: null,
        maskImage: null,
        generatedImage: null,
        mode: 'capture',
      }),

      // Parcel context actions
      setParcelContext: (context) => set({
        parcelId: context.parcelId || null,
        address: context.address || null,
        coordinates: context.coordinates || null,
      }),

      setZoningContext: (zoning) => set({ zoningContext: zoning, zoningSources: [] }),

      // Fills gaps only: a number already on the context (from the map layer) wins.
      applyDistrictStandards: (code, standards, sources) => set((state) => {
        const z = state.zoningContext;
        if (!z || z.zoningDistrict !== code) return state;
        const fill: Partial<ZoningContext> = {};
        if (z.maxHeight === undefined && standards.maxHeight !== undefined) fill.maxHeight = standards.maxHeight;
        if (z.maxStories === undefined && standards.maxStories !== undefined) fill.maxStories = standards.maxStories;
        if (z.setbacks === undefined && standards.setbacks !== undefined) fill.setbacks = standards.setbacks;
        if (z.maxFAR === undefined && standards.maxFAR !== undefined) fill.maxFAR = standards.maxFAR;
        const found = Object.values(standards).some((v) => v !== undefined);
        return {
          zoningContext: { ...z, ...fill },
          zoningSources: found ? sources : [],
        };
      }),
      setIsLoadingStandards: (b) => set({ isLoadingStandards: b }),
      setStandardsLookupFailed: (b) => set({ standardsLookupFailed: b }),

      // Canvas actions
      setActiveTool: (tool) => set({ activeTool: tool }),
      setBrushSize: (size) => set({ brushSize: Math.max(5, Math.min(50, size)) }),
      setIsDrawing: (drawing) => set({ isDrawing: drawing }),
      clearMask: () => set({ maskImage: null }),

      // Zoom/pan actions
      setZoomLevel: (zoom) => set({ zoomLevel: Math.max(0.5, Math.min(5, zoom)) }),
      zoomIn: () => set((state) => ({ zoomLevel: Math.min(5, state.zoomLevel * 1.25) })),
      zoomOut: () => set((state) => ({ zoomLevel: Math.max(0.5, state.zoomLevel / 1.25) })),
      resetZoom: () => set({ zoomLevel: 1, panOffset: { x: 0, y: 0 } }),
      setPanOffset: (offset) => set({ panOffset: offset }),

      // Generation actions
      setPrompt: (prompt) => set({ prompt }),
      setIsGenerating: (generating) => set({ isGenerating: generating }),
      setGenerationProgress: (progress) => set({ generationProgress: progress }),
      setGenerationError: (error) => set({ generationError: error }),

      // History actions
      addToHistory: (entry) => {
        const state = get();
        const newEntry: HistoryEntry = {
          ...entry,
          timestamp: Date.now(),
        };

        // Remove any "future" entries if we're not at the end
        const newHistory = state.history.slice(0, state.historyIndex + 1);
        newHistory.push(newEntry);

        // Keep max 20 history entries
        if (newHistory.length > 20) {
          newHistory.shift();
        }

        set({
          history: newHistory,
          historyIndex: newHistory.length - 1,
        });
      },

      undo: () => {
        const state = get();
        if (state.historyIndex > 0) {
          const prevEntry = state.history[state.historyIndex - 1];
          set({
            historyIndex: state.historyIndex - 1,
            sourceImage: prevEntry.sourceImage,
            maskImage: prevEntry.maskImage || null,
            prompt: prevEntry.prompt || '',
            generatedImage: prevEntry.generatedImage || null,
          });
        }
      },

      redo: () => {
        const state = get();
        if (state.historyIndex < state.history.length - 1) {
          const nextEntry = state.history[state.historyIndex + 1];
          set({
            historyIndex: state.historyIndex + 1,
            sourceImage: nextEntry.sourceImage,
            maskImage: nextEntry.maskImage || null,
            prompt: nextEntry.prompt || '',
            generatedImage: nextEntry.generatedImage || null,
          });
        }
      },

      canUndo: () => get().historyIndex > 0,
      canRedo: () => get().historyIndex < get().history.length - 1,

      // Option / refine / zoning-check actions
      startOptions: (count) => {
        const runId = get().optionsRunId + 1;
        set({
          options: Array.from({ length: count }, (): OptionSlot => ({ status: 'pending' })),
          optionsRunId: runId,
          mode: 'generate',
          refineSteps: [],
          zoningCheck: null,
        });
        return runId;
      },

      // Results from a run that is no longer current (new run, or reset) are dropped.
      setOption: (index, slot, runId) => set((state) => (
        runId !== state.optionsRunId
          ? state
          : { options: state.options.map((o, i) => (i === index ? slot : o)) }
      )),

      finishOptions: (runId) => set((state) => (
        runId !== state.optionsRunId ? state : { isGenerating: false }
      )),

      chooseOption: (index) => {
        const slot = get().options[index];
        if (!slot || slot.status !== 'done') return;
        set({ generatedImage: slot.image, refineSteps: [slot.image], zoningCheck: null, mode: 'result' });
      },

      pushRefine: (image) => set((state) => ({
        refineSteps: [...state.refineSteps, image],
        generatedImage: image,
        zoningCheck: null,
      })),

      pushRefineFrom: (fromImage, image) => {
        if (get().generatedImage !== fromImage) return false;
        get().pushRefine(image);
        return true;
      },

      stepBackRefine: () => {
        const { refineSteps } = get();
        if (refineSteps.length <= 1) return;
        const next = refineSteps.slice(0, -1);
        set({
          refineSteps: next,
          generatedImage: next[next.length - 1],
          zoningCheck: null,
        });
      },

      setZoningCheck: (v) => set({ zoningCheck: v }),
      setIsCheckingZoning: (b) => set({ isCheckingZoning: b }),
      setPendingMapCapture: (image, center = null) => set({
        pendingMapCapture: image,
        pendingMapCenter: center,
      }),

      // Screenshot gallery actions
      addScreenshot: (image, context) => {
        const newScreenshot: ScreenshotEntry = {
          id: `screenshot-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          image,
          address: context?.address,
          zoneCode: context?.zoneCode,
          zoneCategory: context?.zoneCategory,
          coordinates: context?.coordinates,
          sourceType: context?.sourceType,
          timestamp: Date.now(),
        };
        set((state) => ({
          screenshots: [newScreenshot, ...state.screenshots].slice(0, 20), // Keep max 20
        }));
        return newScreenshot.id;
      },

      removeScreenshot: (id) => {
        set((state) => ({
          screenshots: state.screenshots.filter((s) => s.id !== id),
        }));
      },

      selectScreenshot: (id) => {
        const screenshot = get().screenshots.find((s) => s.id === id);
        if (screenshot) {
          set({
            sourceImage: screenshot.image,
            maskImage: null,
            address: screenshot.address || null,
            coordinates: screenshot.coordinates || null,
            zoningContext: screenshot.zoneCode
              ? { zoningDistrict: screenshot.zoneCode, zoningCategory: screenshot.zoneCategory }
              : null,
            zoningSources: [],
            sourceType: screenshot.sourceType || null,
            mode: 'edit',
          });
        }
      },

      clearScreenshots: () => set({ screenshots: [] }),

      // Visualization gallery actions
      saveVisualization: () => {
        const state = get();
        if (!state.sourceImage || !state.generatedImage) return;

        const newVisualization: VisualizationEntry = {
          id: `viz-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          sourceImage: state.sourceImage,
          generatedImage: state.generatedImage,
          maskImage: state.maskImage || undefined,
          prompt: state.prompt,
          address: state.address || undefined,
          zoneCode: state.zoningContext?.zoningDistrict,
          coordinates: state.coordinates || undefined,
          sourceType: state.sourceType || undefined,
          timestamp: Date.now(),
        };

        set((s) => ({
          visualizations: [newVisualization, ...s.visualizations].slice(0, 50), // Keep max 50
        }));
      },

      removeVisualization: (id) => {
        set((state) => ({
          visualizations: state.visualizations.filter((v) => v.id !== id),
        }));
      },

      loadVisualization: (id) => {
        const visualization = get().visualizations.find((v) => v.id === id);
        if (visualization) {
          set({
            sourceImage: visualization.sourceImage,
            generatedImage: visualization.generatedImage,
            refineSteps: [visualization.generatedImage],
            zoningCheck: null,
            zoningSources: [],
            maskImage: visualization.maskImage || null,
            prompt: visualization.prompt,
            address: visualization.address || null,
            coordinates: visualization.coordinates || null,
            zoningContext: visualization.zoneCode
              ? { zoningDistrict: visualization.zoneCode }
              : null,
            sourceType: visualization.sourceType || null,
            mode: 'result',
          });
        }
      },

      clearVisualizations: () => set({ visualizations: [] }),

      // Analyze mode actions
      setAnalyzeMode: (enabled) => set({
        analyzeMode: enabled,
        analysisResult: null,
        analysisError: null,
      }),

      setAnalysisResult: (result) => set({ analysisResult: result }),
      setIsAnalyzing: (analyzing) => set({ isAnalyzing: analyzing }),
      setAnalysisError: (error) => set({ analysisError: error }),

      // Reset
      // Keeps in-session captures and renders; closing the visualizer must not erase them.
      reset: () => set((state) => ({
        ...initialState,
        optionsRunId: state.optionsRunId + 1, // never back to 0: orphans any in-flight run
        screenshots: state.screenshots,
        visualizations: state.visualizations,
        brushSize: state.brushSize,
        activeTool: state.activeTool,
      })),
    }),
    {
      name: 'mkedev-visualizer',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        // Tool preferences only. Captures and renders stay in memory for the session:
        // at 2048 px they would blow the ~5 MB local-storage quota.
        brushSize: state.brushSize,
        activeTool: state.activeTool,
      }),
    }
  )
);
