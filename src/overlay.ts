import { createContext, useContext } from 'react';

/** Lets the shared bottom bar open Settings without threading a prop through every screen. */
export const OverlayContext = createContext<() => void>(() => {});
export const useOverlay = () => useContext(OverlayContext);
