import { createContext, useContext } from "react";

export type Destination = "arcade" | "beach";

export const ArcadeContext = createContext<{
  open: (destination: Destination, resume: () => void, stopGameAudio: () => void, audioEnabled: boolean) => void;
  returning: Destination | null;
} | null>(null);

export const useArcade = () => useContext(ArcadeContext);
