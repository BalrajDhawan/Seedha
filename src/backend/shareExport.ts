import { Platform, Share } from 'react-native';

/** Hands the exported JSON to the user: a file download on web, the share sheet on Android. */
export async function shareExport(fileName: string, json: string): Promise<void> {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }
  await Share.share({ title: fileName, message: json });
}
