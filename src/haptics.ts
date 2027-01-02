import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** Android 14 (API 34) 起才有 Segment_Frequent_Tick 这类系统级超轻触感 */
const ANDROID_LIGHTEST_SDK = 34;

/**
 * Android 14+ 使用系统 HapticFeedbackConstants.SEGMENT_FREQUENT_TICK，
 * 这是系统里最轻的一档触感；如果设备不支持再退回 expo-haptics 的 Soft。
 */
function androidLightest(): boolean {
  if (Platform.OS !== 'android' || Number(Platform.Version) < ANDROID_LIGHTEST_SDK) {
    return false;
  }
  Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Frequent_Tick).catch(() =>
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {}),
  );
  return true;
}

/** 全局轻触反馈 */
export function tapHaptic(): void {
  if (androidLightest()) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {});
}

/** 选项切换 / 滚轮停靠这类“选中”反馈，同样用最轻的一档 */
export function selectHaptic(): void {
  if (androidLightest()) return;
  Haptics.selectionAsync().catch(() => {});
}
