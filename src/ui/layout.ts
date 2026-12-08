import { useWindowDimensions } from 'react-native';

/**
 * Size classes, roughly like iPadOS:
 * - wide: tablet-sized window (either orientation) → roomier month grid, centered sheets
 * - split: landscape tablet → month grid with a side panel for the selected day
 */
export function useLayout() {
  const { width, height } = useWindowDimensions();
  const wide = Math.min(width, height) >= 600 && width >= 700;
  const split = wide && width >= 1000 && width > height;
  return { width, height, wide, split, landscape: width > height };
}
