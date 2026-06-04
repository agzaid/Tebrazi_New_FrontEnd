import React, { useMemo } from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { useTheme } from '../../theme';

const SIZES = {
  sm: { size: 32, fontSize: 12, onlineDot: 8 },
  md: { size: 44, fontSize: 16, onlineDot: 10 },
  lg: { size: 64, fontSize: 22, onlineDot: 14 },
  xl: { size: 96, fontSize: 32, onlineDot: 18 },
};

function getInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function Avatar({
  source,
  name,
  size = 'md',
  showOnline = false,
  style,
  accessibilityLabel,
}) {
  const { colors } = useTheme();

  const sizeConfig = SIZES[size] || SIZES.md;
  const initials = useMemo(() => getInitials(name), [name]);
  const isXL = size === 'xl';

  return (
    <View
      style={[
        styles.container,
        {
          width: sizeConfig.size,
          height: sizeConfig.size,
          borderRadius: sizeConfig.size / 2,
        },
        isXL && {
          borderWidth: 2,
          borderColor: colors.primary,
        },
        style,
      ]}
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel || name || 'Avatar'}
    >
      {source ? (
        <Image
          source={typeof source === 'string' ? { uri: source } : source}
          style={[
            styles.image,
            {
              width: sizeConfig.size,
              height: sizeConfig.size,
              borderRadius: sizeConfig.size / 2,
            },
          ]}
        />
      ) : (
        <View
          style={[
            styles.initialsContainer,
            {
              width: sizeConfig.size,
              height: sizeConfig.size,
              borderRadius: sizeConfig.size / 2,
              backgroundColor: colors.primary,
            },
          ]}
        >
          <Text
            style={[
              styles.initialsText,
              {
                fontSize: sizeConfig.fontSize,
                fontFamily: 'Outfit',
                color: '#0F0F0F',
              },
            ]}
            numberOfLines={1}
          >
            {initials}
          </Text>
        </View>
      )}

      {showOnline && (
        <View
          style={[
            styles.onlineDot,
            {
              width: sizeConfig.onlineDot,
              height: sizeConfig.onlineDot,
              borderRadius: sizeConfig.onlineDot / 2,
              backgroundColor: colors.success,
              borderColor: colors.background,
              borderWidth: 2,
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    overflow: 'visible',
  },
  image: {
    resizeMode: 'cover',
  },
  initialsContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsText: {
    fontWeight: '700',
    textAlign: 'center',
  },
  onlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
  },
});
