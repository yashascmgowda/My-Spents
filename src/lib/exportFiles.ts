import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  buildExpenseFileName,
  buildExpensesCsv,
  buildExpensesXlsxBytes,
} from './export';
import type { Expense } from './types';

export type ExportFormat = 'csv' | 'xlsx';

const MIME_TYPES: Record<ExportFormat, string> = {
  csv: 'text/csv',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

function triggerWebDownload(fileName: string, data: BlobPart, mimeType: string): void {
  if (typeof document === 'undefined') {
    throw new Error('Downloads are not available in this browser.');
  }
  const blob = new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Exports the given expenses as a CSV or Excel file.
 * Web downloads the file. Android and iOS open the system share sheet.
 */
export async function exportExpensesToFile(
  expenses: Expense[],
  scopeLabel: string,
  format: ExportFormat,
): Promise<{ fileName: string }> {
  if (!expenses || expenses.length === 0) {
    throw new Error('There are no transactions to export for this selection.');
  }
  const fileName = buildExpenseFileName(expenses, scopeLabel, format);
  const mimeType = MIME_TYPES[format];

  if (Platform.OS === 'web') {
    if (format === 'csv') {
      triggerWebDownload(fileName, buildExpensesCsv(expenses), `${mimeType};charset=utf-8`);
    } else {
      const bytes = buildExpensesXlsxBytes(expenses);
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      triggerWebDownload(fileName, buffer, mimeType);
    }
    return { fileName };
  }

  const file = new File(Paths.cache, fileName);
  try {
    if (file.exists) file.delete();
  } catch {
    // Ignore cleanup errors; create({ overwrite: true }) below also replaces it.
  }
  file.create({ overwrite: true });
  if (format === 'csv') {
    await file.write(buildExpensesCsv(expenses));
  } else {
    await file.write(buildExpensesXlsxBytes(expenses));
  }

  const sharingAvailable = await Sharing.isAvailableAsync();
  if (!sharingAvailable) {
    throw new Error('File sharing is not available on this device. The file is saved in the app cache: ' + file.uri);
  }

  await Sharing.shareAsync(file.uri, {
    mimeType,
    dialogTitle: 'Export My Spents transactions',
    UTI: format === 'csv' ? 'public.comma-separated-values-text' : 'org.openxmlformats.spreadsheetml.sheet',
  });
  return { fileName };
}
