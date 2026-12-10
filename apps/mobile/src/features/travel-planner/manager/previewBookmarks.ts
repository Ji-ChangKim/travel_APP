import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { importMapsLink } from '@/features/workspace/schedule/manager/mapsLinkImport';
import {
  bookmarkFileLimit,
  bookmarkKey,
  bookmarkUrl,
  type BookmarkSource,
} from '../model/bookmarkImport';
import type { ManualPlaceValues } from '../ui/PlannerSheets';

export type BookmarkCandidate =
  | { status: 'ready'; value: ManualPlaceValues; label: string }
  | { status: 'duplicate' | 'invalid'; label: string };

export async function pickBookmarkCsv(): Promise<string | null> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: [
      'text/csv',
      'text/comma-separated-values',
      'application/vnd.ms-excel',
      'text/plain',
      'application/octet-stream',
    ],
    copyToCacheDirectory: true,
    multiple: false,
    base64: false,
  });
  if (picked.canceled) return null;
  const asset = picked.assets[0]!;
  if (!/\.csv$/i.test(asset.name) || (asset.size ?? 0) > bookmarkFileLimit)
    throw new Error('INVALID_BOOKMARK_FILE');
  if (Platform.OS === 'web') {
    if (!asset.file || asset.file.size > bookmarkFileLimit)
      throw new Error('INVALID_BOOKMARK_FILE');
    return asset.file.text();
  }
  const file = new File(asset.uri);
  try {
    if (file.size > bookmarkFileLimit) throw new Error('INVALID_BOOKMARK_FILE');
    return await file.text();
  } finally {
    file.delete();
  }
}

export async function previewBookmarks(
  sources: readonly BookmarkSource[],
  owner: string,
  existing: readonly string[],
): Promise<BookmarkCandidate[]> {
  const urls = new Set<string>();
  const places = new Set(existing);
  const results: BookmarkCandidate[] = [];
  for (let start = 0; start < sources.length; start += 4) {
    const group = await Promise.all(
      sources.slice(start, start + 4).map(async (source) => {
        const label = source.title || source.url;
        try {
          const url = bookmarkUrl(source);
          if (urls.has(url)) return { status: 'duplicate' as const, label };
          urls.add(url);
          const place = await importMapsLink(url, owner);
          const title = (source.title || place.query).slice(0, 100).trim();
          if (!title) return { status: 'invalid' as const, label };
          const location =
            place.latitude !== undefined && place.longitude !== undefined
              ? { latitude: place.latitude, longitude: place.longitude }
              : null;
          return {
            status: 'ready' as const,
            key: bookmarkKey(title, location),
            label: title,
            value: {
              title,
              address: place.address || '',
              latitude: location?.latitude.toString() || '',
              longitude: location?.longitude.toString() || '',
            },
          };
        } catch {
          return { status: 'invalid' as const, label };
        }
      }),
    );
    for (const candidate of group) {
      if (candidate.status !== 'ready') results.push(candidate);
      else if (places.has(candidate.key))
        results.push({ status: 'duplicate', label: candidate.label });
      else {
        places.add(candidate.key);
        results.push(candidate);
      }
    }
  }
  return results;
}
