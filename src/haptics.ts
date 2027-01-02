import * as Haptics from 'expo-haptics';

/**
 * 全局轻触反馈。
 * 使用 expo-haptics 的 Soft 冲击：Android 上是 30% 振幅的短震动，比直接
 * Vibration.vibrate() 的默认振幅轻很多；设备不支持时静默忽略。
 */
export function tapHaptic(): void {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {});
}

/** 选项切换 / 滚轮停靠这类“选中”反馈，同样是轻量级 */
export function selectHaptic(): void {
  Haptics.selectionAsync().catch(() => {});
}
