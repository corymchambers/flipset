import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Alert,
  Modal,
  TextInput as RNTextInput,
  TouchableOpacity,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks';
import { useOnboardingContext, useReviewPrompt } from '@/contexts';
import { FeedbackForm } from '@/components/feedback';
import { Spacing, FontSize, FontWeight, BorderRadius } from '@/constants/theme';
import { exportData, exportDataByCategories, findImportConflicts, importData, getAllCategories, getCardCount } from '@/database';
import { Button, Card } from '@/components/ui';
import { ImportConflictResolution, ExportData, CategoryWithCount } from '@/types';
import { UNCATEGORIZED_ID } from '@/constants';

export default function SettingsScreen() {
  const { colors, isDark, setThemeMode } = useTheme();
  const { showOnboardingAgain } = useOnboardingContext();
  const { showFeedbackForm, hideFeedbackForm, isFeedbackFormVisible } = useReviewPrompt();
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pasteModalVisible, setPasteModalVisible] = useState(false);
  const [pasteContent, setPasteContent] = useState('');
  const [showExportCategorySheet, setShowExportCategorySheet] = useState(false);
  const [selectedExportCategories, setSelectedExportCategories] = useState<string[]>([]);
  const [exportCategories, setExportCategories] = useState<CategoryWithCount[]>([]);
  const [exportAction, setExportAction] = useState<'file' | 'copy'>('file');

  const validateExportData = (data: unknown): { valid: boolean; error?: string } => {
    if (!data || typeof data !== 'object') {
      return { valid: false, error: 'Invalid JSON structure' };
    }

    const obj = data as Record<string, unknown>;

    if (typeof obj.version !== 'number') {
      return { valid: false, error: 'Missing or invalid "version" field' };
    }

    if (!Array.isArray(obj.categories)) {
      return { valid: false, error: 'Missing or invalid "categories" array' };
    }

    if (!Array.isArray(obj.cards)) {
      return { valid: false, error: 'Missing or invalid "cards" array' };
    }

    for (let i = 0; i < obj.categories.length; i++) {
      const cat = obj.categories[i] as Record<string, unknown>;
      if (!cat.id || !cat.name) {
        return { valid: false, error: `Category at index ${i} is missing "id" or "name"` };
      }
    }

    for (let i = 0; i < obj.cards.length; i++) {
      const card = obj.cards[i] as Record<string, unknown>;
      if (!card.id) {
        return { valid: false, error: `Card at index ${i} is missing "id"` };
      }
      if (typeof card.front_content !== 'string') {
        return { valid: false, error: `Card at index ${i} is missing "front_content"` };
      }
      if (typeof card.back_content !== 'string') {
        return { valid: false, error: `Card at index ${i} is missing "back_content"` };
      }
      if (!Array.isArray(card.category_ids)) {
        return { valid: false, error: `Card at index ${i} is missing "category_ids" array` };
      }
    }

    return { valid: true };
  };

  const openExportCategorySheet = async (action: 'file' | 'copy') => {
    const cardCount = await getCardCount();
    if (cardCount === 0) {
      Alert.alert('No Cards', 'Create some flashcards before exporting.');
      return;
    }

    const cats = await getAllCategories();
    const filtered = cats.filter(c => c.id !== UNCATEGORIZED_ID);

    // Skip category selection if there are no user-created categories
    if (filtered.length === 0) {
      setExportAction(action);
      if (action === 'file') {
        await handleExportFile();
      } else {
        await handleExportCopy();
      }
      return;
    }

    setExportCategories(filtered);
    setSelectedExportCategories(filtered.map(c => c.id));
    setExportAction(action);
    setShowExportCategorySheet(true);
  };

  const toggleExportCategory = (id: string) => {
    setSelectedExportCategories(prev =>
      prev.includes(id)
        ? prev.filter(cid => cid !== id)
        : [...prev, id]
    );
  };

  const toggleAllExportCategories = () => {
    if (selectedExportCategories.length === exportCategories.length) {
      setSelectedExportCategories([]);
    } else {
      setSelectedExportCategories(exportCategories.map(c => c.id));
    }
  };

  const getExportData = async (): Promise<ExportData> => {
    if (selectedExportCategories.length === exportCategories.length) {
      return exportData();
    }
    return exportDataByCategories(selectedExportCategories);
  };

  const handleExportConfirm = async () => {
    setShowExportCategorySheet(false);

    if (selectedExportCategories.length === 0) {
      Alert.alert('No Categories', 'Please select at least one category to export.');
      return;
    }

    if (exportAction === 'file') {
      await handleExportFile();
    } else {
      await handleExportCopy();
    }
  };

  const handleExportFile = async () => {
    try {
      setExporting(true);

      const data = await getExportData();
      const json = JSON.stringify(data, null, 2);
      const filename = `flipset-export-${new Date().toISOString().split('T')[0]}.json`;
      const file = new File(Paths.cache, filename);

      await file.write(json);

      const canShare = await Sharing.isAvailableAsync();

      if (canShare) {
        await Sharing.shareAsync(file.uri, {
          mimeType: 'application/json',
          dialogTitle: 'Export Flashcards',
          UTI: 'public.json',
        });
      } else {
        Alert.alert('Export Complete', `File saved to: ${file.uri}`);
      }
    } catch (error) {
      console.error('Export failed:', error);
      Alert.alert('Export Failed', 'An error occurred while exporting your data.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportCopy = async () => {
    try {
      setExporting(true);

      const data = await getExportData();
      const json = JSON.stringify(data, null, 2);

      await Clipboard.setStringAsync(json);
      Alert.alert('Copied', 'Export data copied to clipboard.');
    } catch (error) {
      console.error('Export failed:', error);
      Alert.alert('Export Failed', 'An error occurred while exporting your data.');
    } finally {
      setExporting(false);
    }
  };

  const handleImportFile = async () => {
    try {
      setImporting(true);

      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/json',
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const pickedFile = result.assets[0];
      const importFile = new File(pickedFile.uri);
      const content = await importFile.text();

      await processImport(content);
    } catch (error) {
      console.error('Import failed:', error);
      Alert.alert('Import Failed', 'An error occurred while importing your data.');
    } finally {
      setImporting(false);
    }
  };

  const openPasteModal = () => {
    setPasteContent('');
    setPasteModalVisible(true);
  };

  const handlePasteImport = async () => {
    if (!pasteContent.trim()) {
      Alert.alert('Empty', 'Please paste your JSON data first.');
      return;
    }

    setPasteModalVisible(false);
    setImporting(true);

    try {
      await processImport(pasteContent);
    } finally {
      setImporting(false);
      setPasteContent('');
    }
  };

  const processImport = async (content: string) => {
    let data: ExportData;

    try {
      data = JSON.parse(content);
    } catch {
      Alert.alert('Invalid JSON', 'The data is not valid JSON. Please check the format and try again.');
      return;
    }

    const validation = validateExportData(data);
    if (!validation.valid) {
      Alert.alert('Invalid Data', validation.error || 'The data format is incorrect.');
      return;
    }

    const conflicts = await findImportConflicts(data);

    if (conflicts.length > 0) {
      Alert.alert(
        'Category Conflicts',
        `The following categories already exist: ${conflicts.join(', ')}. What would you like to do?`,
        [
          {
            text: 'Cancel',
            style: 'cancel',
          },
          {
            text: 'Merge Cards',
            onPress: () => doImport(data, conflicts, 'merge'),
          },
          {
            text: 'Overwrite',
            style: 'destructive',
            onPress: () => doImport(data, conflicts, 'overwrite'),
          },
        ]
      );
    } else {
      await doImport(data, [], 'merge');
    }
  };

  const doImport = async (
    data: ExportData,
    conflicts: string[],
    resolution: ImportConflictResolution
  ) => {
    try {
      const resolutionMap = new Map<string, ImportConflictResolution>();
      conflicts.forEach(name => resolutionMap.set(name, resolution));

      const result = await importData(data, resolutionMap);

      Alert.alert(
        'Import Complete',
        `Imported ${result.cardsImported} cards and ${result.categoriesImported} new categories.`
      );
    } catch (error) {
      console.error('Import failed:', error);
      Alert.alert('Import Failed', 'An error occurred while importing your data.');
    }
  };

  return (
    <>
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.content}
      >
        <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 0 }]}>
          Appearance
        </Text>

        <Card style={styles.card}>
          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Ionicons
                name={isDark ? 'moon-outline' : 'sunny-outline'}
                size={22}
                color={colors.primary}
                style={styles.settingIcon}
              />
              <Text style={[styles.settingLabel, { color: colors.text }]}>
                Dark Mode
              </Text>
            </View>
            <Switch
              value={isDark}
              onValueChange={(value) => setThemeMode(value ? 'dark' : 'light')}
              trackColor={{ false: '#767577', true: colors.primary }}
              thumbColor="#f4f3f4"
              ios_backgroundColor="#767577"
            />
          </View>
        </Card>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Support
        </Text>

        <Card style={styles.card}>
          <Button
            title="View Welcome Screen"
            variant="secondary"
            onPress={showOnboardingAgain}
          />
          <Button
            title="Leave Feedback"
            variant="secondary"
            onPress={showFeedbackForm}
            style={styles.feedbackButton}
          />
        </Card>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Data Management
        </Text>

        <Card style={styles.card}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            Export Flashcards
          </Text>
          <Text style={[styles.cardDescription, { color: colors.textSecondary }]}>
            Export all your flashcards and categories as JSON.
          </Text>
          <View style={styles.buttonRow}>
            <Button
              title="Share File"
              onPress={() => openExportCategorySheet('file')}
              loading={exporting}
              variant="secondary"
              style={styles.button}
            />
            <Button
              title="Copy JSON"
              onPress={() => openExportCategorySheet('copy')}
              loading={exporting}
              variant="secondary"
              style={styles.button}
            />
          </View>
        </Card>

        <Card style={styles.card}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            Import Flashcards
          </Text>
          <Text style={[styles.cardDescription, { color: colors.textSecondary }]}>
            Import flashcards from a JSON file or paste JSON data.
          </Text>
          <View style={styles.buttonRow}>
            <Button
              title="Choose File"
              onPress={handleImportFile}
              loading={importing}
              variant="secondary"
              style={styles.button}
            />
            <Button
              title="Paste JSON"
              onPress={openPasteModal}
              loading={importing}
              variant="secondary"
              style={styles.button}
            />
          </View>
        </Card>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          About
        </Text>

        <Card style={styles.card}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            Flipset
          </Text>
          <Text style={[styles.cardDescription, { color: colors.textSecondary }]}>
            Version {Constants.expoConfig?.version} ({Constants.expoConfig?.ios?.buildNumber || Constants.expoConfig?.android?.versionCode})
          </Text>
          <Text style={[styles.cardDescription, { color: colors.textSecondary }]}>
            A simple, offline-first flashcard app for effective learning.
          </Text>
        </Card>
      </ScrollView>

      <FeedbackForm
        visible={isFeedbackFormVisible}
        onClose={hideFeedbackForm}
        title="Leave Feedback"
        description="We'd love to hear from you. How can we improve Flipset?"
      />

      <Modal
        visible={pasteModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setPasteModalVisible(false)}
      >
        <SafeAreaView style={[styles.modalContainer, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <TouchableOpacity onPress={() => setPasteModalVisible(false)}>
              <Text style={[styles.modalCancel, { color: colors.primary }]}>Cancel</Text>
            </TouchableOpacity>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Paste JSON</Text>
            <TouchableOpacity onPress={handlePasteImport}>
              <Text style={[styles.modalImport, { color: colors.primary }]}>Import</Text>
            </TouchableOpacity>
          </View>

          <KeyboardAvoidingView
            style={styles.modalContent}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <Text style={[styles.modalInstructions, { color: colors.textSecondary }]}>
              Paste your Flipset export JSON below:
            </Text>
            <RNTextInput
              style={[
                styles.pasteInput,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
              value={pasteContent}
              onChangeText={setPasteContent}
              placeholder="Paste JSON here..."
              placeholderTextColor={colors.textTertiary}
              multiline
              textAlignVertical="top"
              autoFocus
            />
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* Export Category Selection */}
      <Modal
        visible={showExportCategorySheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowExportCategorySheet(false)}
      >
        <Pressable style={styles.sheetOverlay} onPress={() => setShowExportCategorySheet(false)}>
          <Pressable style={[styles.sheetContent, { backgroundColor: colors.surface }]}>
            <View style={[styles.sheetHandle, { backgroundColor: colors.border }]} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>Export Categories</Text>
              <TouchableOpacity onPress={toggleAllExportCategories}>
                <Text style={[styles.sheetClearText, { color: colors.primary }]}>
                  {selectedExportCategories.length === exportCategories.length ? 'Deselect All' : 'Select All'}
                </Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.sheetScroll} showsVerticalScrollIndicator={false}>
              {exportCategories.map(category => {
                const isSelected = selectedExportCategories.includes(category.id);
                return (
                  <TouchableOpacity
                    key={category.id}
                    style={styles.sheetOption}
                    onPress={() => toggleExportCategory(category.id)}
                  >
                    <View style={styles.sheetOptionLeft}>
                      <View
                        style={[
                          styles.checkbox,
                          {
                            borderColor: isSelected ? colors.primary : colors.border,
                            backgroundColor: isSelected ? colors.primary : 'transparent',
                          },
                        ]}
                      >
                        {isSelected && <Ionicons name="checkmark" size={14} color="#fff" />}
                      </View>
                      <Text style={[styles.sheetOptionText, { color: colors.text }]}>
                        {category.name}
                      </Text>
                    </View>
                    <Text style={[styles.sheetOptionCount, { color: colors.textSecondary }]}>
                      {category.card_count}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TouchableOpacity
              style={[
                styles.sheetDoneButton,
                { backgroundColor: selectedExportCategories.length > 0 ? colors.primary : colors.border },
              ]}
              onPress={handleExportConfirm}
              disabled={selectedExportCategories.length === 0}
            >
              <Text style={styles.sheetDoneButtonText}>
                Export{selectedExportCategories.length > 0 && selectedExportCategories.length < exportCategories.length
                  ? ` (${selectedExportCategories.length})`
                  : ''}
              </Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: Spacing.md,
  },
  sectionTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    marginBottom: Spacing.sm,
    marginTop: Spacing.md,
  },
  card: {
    marginBottom: Spacing.md,
  },
  cardTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    marginBottom: Spacing.xs,
  },
  cardDescription: {
    fontSize: FontSize.sm,
    marginBottom: Spacing.md,
    lineHeight: FontSize.sm * 1.5,
  },
  feedbackButton: {
    marginTop: Spacing.sm,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  button: {
    flex: 1,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  settingIcon: {
    marginRight: Spacing.sm,
  },
  settingLabel: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
  },
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
  },
  modalCancel: {
    fontSize: FontSize.md,
  },
  modalImport: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
  },
  modalContent: {
    flex: 1,
    padding: Spacing.md,
  },
  modalInstructions: {
    fontSize: FontSize.sm,
    marginBottom: Spacing.sm,
  },
  pasteInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    fontSize: FontSize.sm,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheetContent: {
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    paddingBottom: Spacing.xl,
    maxHeight: '70%',
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: Spacing.sm,
    marginBottom: Spacing.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
  },
  sheetTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
  },
  sheetClearText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
  },
  sheetScroll: {
    maxHeight: 300,
  },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  sheetOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  sheetOptionText: {
    fontSize: FontSize.md,
  },
  sheetOptionCount: {
    fontSize: FontSize.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetDoneButton: {
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.md,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
  },
  sheetDoneButtonText: {
    color: '#0a0a0a',
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
  },
});
