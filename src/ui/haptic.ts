// One very light tick for page turns: Android's own clock tick (played by the system right away,
// lighter than any vibration pattern), the selection tick on iOS, nothing on the web.
import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

export function tick() {
  if (Platform.OS === 'android') Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Clock_Tick).catch(() => {});
  else if (Platform.OS === 'ios') Haptics.selectionAsync().catch(() => {});
}
