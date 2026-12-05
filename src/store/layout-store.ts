import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type RightPanelTab = 'queue' | 'lyrics' | 'friends' | 'visualizer' | 'effects';
export type NeoSidePanelTab = 'lyrics' | 'up-next' | 'nerd-stats' | null;

interface LayoutState {
  isSidebarOpen: boolean;
  isRightPanelOpen: boolean;
  activeTab: 'lyrics' | 'visualizer' | 'effects';
  rightPanelTab: RightPanelTab;
  neoSidePanel: NeoSidePanelTab;
  fullScreenPlayerOpen: boolean;
  eqBass: number;
  eqMid: number;
  eqTreble: number;
  reverb: number;
  isVisualizerEnabled: boolean;
  visualizerStyle: 'bars' | 'wave' | 'retro' | 'nebula';

  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  toggleRightPanel: () => void;
  setRightPanelOpen: (open: boolean) => void;
  setActiveTab: (tab: 'lyrics' | 'visualizer' | 'effects') => void;
  setRightPanelTab: (tab: RightPanelTab) => void;
  setNeoSidePanel: (tab: NeoSidePanelTab) => void;
  toggleNeoSidePanel: (tab: Exclude<NeoSidePanelTab, null>) => void;
  setFullScreenPlayerOpen: (open: boolean) => void;
  setEq: (band: 'bass' | 'mid' | 'treble', value: number) => void;
  setReverb: (value: number) => void;
  setVisualizerEnabled: (enabled: boolean) => void;
  setVisualizerStyle: (style: 'bars' | 'wave' | 'retro' | 'nebula') => void;
}

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set) => ({
      isSidebarOpen: true,
      isRightPanelOpen: false,
      activeTab: 'lyrics',
      rightPanelTab: 'queue',
      neoSidePanel: null,
      fullScreenPlayerOpen: false,
      eqBass: 50,
      eqMid: 50,
      eqTreble: 50,
      reverb: 0,
      isVisualizerEnabled: true,
      visualizerStyle: 'bars',

      toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
      setSidebarOpen: (open) => set({ isSidebarOpen: open }),
      toggleRightPanel: () => set((state) => ({ isRightPanelOpen: !state.isRightPanelOpen })),
      setRightPanelOpen: (open) => set({ isRightPanelOpen: open }),
      setActiveTab: (tab) => set({ activeTab: tab }),
      setRightPanelTab: (tab) => set({ rightPanelTab: tab, activeTab: tab as any }),
      setNeoSidePanel: (neoSidePanel) => set({ neoSidePanel }),
      toggleNeoSidePanel: (tab) =>
        set((state) => ({
          neoSidePanel: state.neoSidePanel === tab ? null : tab,
        })),
      setFullScreenPlayerOpen: (fullScreenPlayerOpen) => set({ fullScreenPlayerOpen }),
      setEq: (band, value) => {
        if (band === 'bass') set({ eqBass: value });
        else if (band === 'mid') set({ eqMid: value });
        else if (band === 'treble') set({ eqTreble: value });
      },
      setReverb: (value) => set({ reverb: value }),
      setVisualizerEnabled: (enabled) => set({ isVisualizerEnabled: enabled }),
      setVisualizerStyle: (style) => set({ visualizerStyle: style }),
    }),
    {
      name: 'neotunes-layout-storage',
      partialize: (state) => ({
        isSidebarOpen: state.isSidebarOpen,
        visualizerStyle: state.visualizerStyle,
        isVisualizerEnabled: state.isVisualizerEnabled,
      }),
    }
  )
);
