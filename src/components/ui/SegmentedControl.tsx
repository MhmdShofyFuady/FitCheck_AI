import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { theme } from '../../theme';

interface SegmentedControlProps<T extends string> {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  const isCompact = options.length >= 3;
  return (
    <View style={[styles.track, isCompact && styles.trackFull]}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => {
              if (active) return;
              Haptics.selectionAsync().catch(() => {});
              onChange(opt.value);
            }}
            style={[
              styles.segment,
              isCompact && styles.segmentCompact,
              active && styles.segmentActive,
            ]}
          >
            <Text
              style={[
                styles.label,
                isCompact && styles.labelCompact,
                active && styles.labelActive,
              ]}
              numberOfLines={1}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignSelf: 'center',
    backgroundColor: theme.colors.chip,
    borderRadius: theme.radius.pill,
    padding: 3,
  },
  trackFull: {
    alignSelf: 'stretch',
  },
  segment: {
    minWidth: 112,
    height: 36,
    borderRadius: theme.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  segmentCompact: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 10,
  },
  segmentActive: {
    backgroundColor: theme.colors.card,
    ...theme.shadow,
  },
  label: {
    fontFamily: theme.font,
    fontSize: 14,
    fontWeight: '500',
    color: theme.colors.muted,
    letterSpacing: -0.2,
  },
  labelCompact: {
    fontSize: 13,
  },
  labelActive: {
    color: theme.colors.ink,
  },
});
