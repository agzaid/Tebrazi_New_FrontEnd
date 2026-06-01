import { useColorScheme } from 'react-native';
import { Colors } from './colors';
import { Fonts, TextStyles } from './typography';
import { Spacing, Radius, Shadows } from './spacing';

export { Colors } from './colors';
export { Fonts, TextStyles } from './typography';
export { Spacing, Radius, Shadows } from './spacing';

/**
 * useTheme hook — returns the active color palette based on system/user preference.
 * Usage: const { colors, isDark } = useTheme();
 */
export function useTheme() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  return {
    colors: isDark ? Colors.dark : Colors.light,
    isDark,
    fonts: Fonts,
    textStyles: TextStyles,
    spacing: Spacing,
    radius: Radius,
    shadows: isDark ? {} : Shadows, // No shadows in dark mode (matching web)
  };
}
