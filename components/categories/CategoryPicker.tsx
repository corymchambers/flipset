import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks';
import { Spacing, FontSize, FontWeight, BorderRadius } from '@/constants/theme';
import { Category } from '@/types';
import { Chip } from '@/components/ui';
import { UNCATEGORIZED_ID } from '@/constants';

const COLLAPSED_MAX_HEIGHT = 84;
const FADE_STEPS = [0, 0.2, 0.4, 0.6, 0.8, 1];

interface CategoryPickerProps {
  categories: Category[];
  selectedIds: string[];
  onToggle: (categoryId: string) => void;
  onAddCategory?: () => void;
  label?: string;
}

export function CategoryPicker({
  categories,
  selectedIds,
  onToggle,
  onAddCategory,
  label,
}: CategoryPickerProps) {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [contentHeight, setContentHeight] = useState(0);

  // Filter out uncategorized and sort selected categories first
  const selectableCategories = categories
    .filter(c => c.id !== UNCATEGORIZED_ID)
    .sort((a, b) => {
      const aSelected = selectedIds.includes(a.id);
      const bSelected = selectedIds.includes(b.id);
      if (aSelected !== bSelected) return aSelected ? -1 : 1;
      return 0;
    });

  const isOverflowing = contentHeight > COLLAPSED_MAX_HEIGHT;

  return (
    <View style={styles.container}>
      {label && (
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          {label}
        </Text>
      )}
      {selectableCategories.length === 0 && !onAddCategory ? (
        <Text style={[styles.empty, { color: colors.textTertiary }]}>
          No categories available
        </Text>
      ) : (
        <>
          <View style={!expanded && isOverflowing ? { maxHeight: COLLAPSED_MAX_HEIGHT, overflow: 'hidden' } : undefined}>
            <View
              style={styles.chipContainer}
              onLayout={(e) => setContentHeight(e.nativeEvent.layout.height)}
            >
              {onAddCategory && (
                <TouchableOpacity
                  style={[styles.addButton, { borderColor: colors.border }]}
                  onPress={onAddCategory}
                >
                  <Ionicons name="add" size={18} color={colors.textSecondary} />
                  <Text style={[styles.addText, { color: colors.textSecondary }]}>Add</Text>
                </TouchableOpacity>
              )}
              {selectableCategories.map((category) => (
                <Chip
                  key={category.id}
                  label={category.name}
                  selected={selectedIds.includes(category.id)}
                  onPress={() => onToggle(category.id)}
                />
              ))}
            </View>
            {!expanded && isOverflowing && (
              <View style={styles.fadeOverlay} pointerEvents="none">
                {FADE_STEPS.map((opacity, i) => (
                  <View
                    key={i}
                    style={[styles.fadeStep, { backgroundColor: colors.background, opacity }]}
                  />
                ))}
              </View>
            )}
          </View>
          {isOverflowing && (
            <TouchableOpacity
              onPress={() => setExpanded(!expanded)}
              style={styles.toggleButton}
            >
              <Text style={[styles.toggleText, { color: colors.primary }]}>
                {expanded ? 'Show less' : `Show all (${selectableCategories.length})`}
              </Text>
              <Ionicons
                name={expanded ? 'chevron-up' : 'chevron-down'}
                size={14}
                color={colors.primary}
              />
            </TouchableOpacity>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.md,
  },
  label: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    marginBottom: Spacing.sm,
  },
  chipContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  empty: {
    fontSize: FontSize.sm,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderStyle: 'dashed',
    gap: Spacing.xs,
  },
  addText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
  },
  toggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingTop: Spacing.xs,
  },
  toggleText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
  },
  fadeOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 28,
    flexDirection: 'column',
  },
  fadeStep: {
    flex: 1,
  },
});
