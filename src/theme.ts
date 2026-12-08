import { useColorScheme } from 'react-native';

// iOS system colors (light / dark), as used by Apple's Calendar app.
export const light = {
  dark: false,
  bg: '#FFFFFF',
  grouped: '#F2F2F7',
  card: '#FFFFFF',
  fill: 'rgba(120,120,128,0.12)',
  label: '#000000',
  secondary: 'rgba(60,60,67,0.6)',
  tertiary: 'rgba(60,60,67,0.3)',
  separator: 'rgba(60,60,67,0.16)',
  accent: '#FF3B30',
  selected: '#000000',
  selectedText: '#FFFFFF',
  glassFill: 'rgba(255,255,255,0.72)',
  glassEdge: 'rgba(255,255,255,0.95)',
  scrim: 'rgba(0,0,0,0.22)',
};

export type Theme = typeof light;

export const dark: Theme = {
  dark: true,
  bg: '#000000',
  grouped: '#000000',
  card: '#1C1C1E',
  fill: 'rgba(118,118,128,0.24)',
  label: '#FFFFFF',
  secondary: 'rgba(235,235,245,0.6)',
  tertiary: 'rgba(235,235,245,0.3)',
  separator: 'rgba(84,84,88,0.55)',
  accent: '#FF453A',
  selected: '#FFFFFF',
  selectedText: '#000000',
  glassFill: 'rgba(44,44,46,0.72)',
  glassEdge: 'rgba(255,255,255,0.14)',
  scrim: 'rgba(0,0,0,0.45)',
};

export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);

export const CAL_COLORS = ['#FF3B30', '#FF9500', '#FFCC00', '#34C759', '#007AFF', '#AF52DE', '#A2845E'];
