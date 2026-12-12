import { createContext, useContext } from "react";

export const ArcadeContext = createContext<{
  open: (resume: () => void, stopGameAudio: () => void, audioEnabled: boolean) => void;
  takeReturnFocus: () => boolean;
} | null>(null);

export const useArcade = () => useContext(ArcadeContext);
