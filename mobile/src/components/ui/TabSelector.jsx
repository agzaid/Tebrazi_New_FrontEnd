import React from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useTheme } from '../../theme';

export default function TabSelector({
  tabs = [],
  activeTab,
  onTabChange,
  style,
}) {
  const { colors, radius } = useTheme();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.container, style]}
      accessibilityRole="tablist"
    >
      {tabs.map((tab) => {
        const isActive = tab.key === activeTab;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onTabChange && onTabChange(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={tab.label}
            style={({ pressed }) => [
              styles.tab,
              {
                backgroundColor: isActive
                  ? colors.primary
                  : 'transparent',
                borderRadius: radius.round,
                borderWidth: isActive ? 0 : 1,
                borderColor: isActive ? 'transparent' : colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.tabText,
                {
                  color: isActive ? '#0F0F0F' : colors.textMuted,
                  fontFamily: 'Inter',
                  fontWeight: isActive ? '600' : '500',
                },
              ]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  tab: {
    paddingVertical: 8,
    paddingHorizontal: 18,
  },
  tabText: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
