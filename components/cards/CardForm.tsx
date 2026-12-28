import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  TouchableOpacity,
  Text,
  Platform,
} from 'react-native';
import { router, useFocusEffect, useNavigation } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/hooks';
import { Spacing } from '@/constants/theme';
import { Category, CardWithCategories } from '@/types';
import { createCard, updateCard, getCardById, getAllCategories, cardWithFrontContentExists } from '@/database';
import { Button } from '@/components/ui';
import { EditableRichTextField, RichTextEditorModal } from '@/components/editor';
import { CategoryPicker } from '@/components/categories';
import { UNCATEGORIZED_ID } from '@/constants';

type EditingField = 'front' | 'back' | null;

interface CardFormProps {
  cardId?: string;
}

export function CardForm({ cardId }: CardFormProps) {
  const { colors } = useTheme();
  const isEditing = !!cardId;

  const [frontContent, setFrontContent] = useState('');
  const [backContent, setBackContent] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [editingField, setEditingField] = useState<EditingField>(null);
  const categoryIdsBeforeAdd = useRef<string[] | null>(null);
  const originalFront = useRef('');
  const originalBack = useRef('');
  const originalCategories = useRef<string[]>([]);

  useEffect(() => {
    loadData();
  }, [cardId]);

  // Refresh categories when returning from add category screen
  useFocusEffect(
    useCallback(() => {
      const refreshCategories = async () => {
        const categoriesData = await getAllCategories();
        const filteredCategories = categoriesData.filter(c => c.id !== UNCATEGORIZED_ID);

        // Auto-select newly created category
        if (categoryIdsBeforeAdd.current !== null) {
          const newCategory = filteredCategories.find(
            c => !categoryIdsBeforeAdd.current!.includes(c.id)
          );
          if (newCategory) {
            setSelectedCategories(prev => [...prev, newCategory.id]);
          }
          categoryIdsBeforeAdd.current = null;
        }

        setCategories(filteredCategories);
      };
      refreshCategories();
    }, [])
  );

  const handleAddCategory = () => {
    categoryIdsBeforeAdd.current = categories.map(c => c.id);
    router.push('/category/new');
  };

  const loadData = async () => {
    try {
      if (isEditing) {
        setLoading(true);
        const [cardData, categoriesData] = await Promise.all([
          getCardById(cardId),
          getAllCategories(),
        ]);

        if (!cardData) {
          Alert.alert('Error', 'Card not found.');
          router.back();
          return;
        }

        setFrontContent(cardData.front_content);
        setBackContent(cardData.back_content);
        const categoryIds = cardData.categories.map(c => c.id);
        setSelectedCategories(categoryIds);
        originalFront.current = cardData.front_content;
        originalBack.current = cardData.back_content;
        originalCategories.current = categoryIds;
        setCategories(categoriesData.filter(c => c.id !== UNCATEGORIZED_ID));
      } else {
        const categoriesData = await getAllCategories();
        setCategories(categoriesData.filter(c => c.id !== UNCATEGORIZED_ID));
      }
    } catch (error) {
      console.error('Failed to load data:', error);
      if (isEditing) {
        Alert.alert('Error', 'Failed to load card.');
        router.back();
      }
    } finally {
      setLoading(false);
    }
  };

  const toggleCategory = (categoryId: string) => {
    setSelectedCategories(prev =>
      prev.includes(categoryId)
        ? prev.filter(id => id !== categoryId)
        : [...prev, categoryId]
    );
  };

  const hasFrontContent = frontContent.trim() !== '' && frontContent !== '<p></p>';
  const hasBackContent = backContent.trim() !== '' && backContent !== '<p></p>';

  const categoriesChanged =
    selectedCategories.length !== originalCategories.current.length ||
    [...selectedCategories].sort().join(',') !== [...originalCategories.current].sort().join(',');

  const hasChanges =
    frontContent !== originalFront.current ||
    backContent !== originalBack.current ||
    categoriesChanged;

  const shouldConfirmDiscard = isEditing ? hasChanges : (hasFrontContent && hasBackContent);

  const navigation = useNavigation();
  useEffect(() => {
    if (shouldConfirmDiscard) {
      navigation.setOptions({
        gestureEnabled: false,
        headerLeft: () => (
          <TouchableOpacity onPress={confirmDiscard} style={{ flexDirection: 'row', alignItems: 'center', marginLeft: Platform.OS === 'ios' ? -8 : 0 }}>
            <Ionicons name="chevron-back" size={28} color={colors.text} />
            {Platform.OS === 'ios' && <Text style={{ color: colors.text, fontSize: 17 }}>Back</Text>}
          </TouchableOpacity>
        ),
      });
    } else {
      navigation.setOptions({
        gestureEnabled: true,
        headerLeft: undefined,
      });
    }
  }, [navigation, shouldConfirmDiscard, colors.text]);

  const confirmDiscard = () => {
    Alert.alert(
      'Discard Card?',
      'You have unsaved changes. Are you sure you want to discard this card?',
      [
        { text: 'Keep Editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => router.back() },
      ]
    );
  };

  const handleCancel = () => {
    if (shouldConfirmDiscard) {
      confirmDiscard();
    } else {
      router.back();
    }
  };

  const handleSave = async () => {
    if (!frontContent.trim() || frontContent === '<p></p>') {
      Alert.alert('Error', 'Please enter content for the front of the card.');
      return;
    }

    return performSave();
  };

  const performSave = async () => {
    try {
      setSaving(true);
      if (isEditing) {
        await updateCard(cardId, frontContent, backContent, selectedCategories);
        router.back();
      } else {
        await createCard(frontContent, backContent, selectedCategories);
        // Pass selected categories back to cards screen to auto-filter
        if (selectedCategories.length > 0) {
          router.replace({
            pathname: '/(tabs)',
            params: { filterCategories: selectedCategories.join(',') },
          });
        } else {
          router.back();
        }
      }
    } catch (error) {
      console.error('Failed to save card:', error);
      Alert.alert('Error', 'Failed to save card. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleEditorSave = async (html: string) => {
    if (editingField === 'front') {
      const duplicate = await cardWithFrontContentExists(html, cardId);
      if (duplicate) {
        Alert.alert(
          'Duplicate Card',
          'A card with the same front already exists. Keep this title anyway?',
          [
            { text: 'Edit', style: 'cancel' },
            {
              text: 'Keep',
              onPress: () => {
                setFrontContent(html);
                setEditingField(null);
              },
            },
          ]
        );
        return;
      }
      setFrontContent(html);
    } else if (editingField === 'back') {
      setBackContent(html);
    }
    setEditingField(null);
  };

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <>
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.content}
        >
          <EditableRichTextField
            label="Front"
            content={frontContent}
            placeholder="Tap to add the term or question..."
            onEdit={() => setEditingField('front')}
          />

          <EditableRichTextField
            label="Back"
            content={backContent}
            placeholder="Tap to add the definition or answer..."
            onEdit={() => setEditingField('back')}
          />

          <CategoryPicker
            label="Categories"
            categories={categories}
            selectedIds={selectedCategories}
            onToggle={toggleCategory}
            onAddCategory={handleAddCategory}
          />
        </ScrollView>

        <SafeAreaView edges={['bottom']} style={[styles.buttonBar, { borderTopColor: colors.border }]}>
          <View style={styles.buttons}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={handleCancel}
              style={styles.button}
            />
            <Button
              title={isEditing ? 'Save Changes' : 'Save Card'}
              onPress={handleSave}
              loading={saving}
              disabled={isEditing && !hasChanges}
              style={styles.button}
            />
          </View>
        </SafeAreaView>
      </View>

      <RichTextEditorModal
        visible={editingField !== null}
        title={editingField === 'front' ? 'Front' : 'Back'}
        initialValue={editingField === 'front' ? frontContent : backContent}
        placeholder={editingField === 'front' ? 'Enter the term or question...' : 'Enter the definition or answer...'}
        onSave={handleEditorSave}
        onCancel={() => setEditingField(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    padding: Spacing.md,
  },
  buttonBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
  },
  buttons: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  button: {
    flex: 1,
  },
});
