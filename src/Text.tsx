import { Platform, StyleSheet, Text as RNText } from 'react-native';
import type { TextProps } from 'react-native';

/**
 * 全局文字组件：
 * 显式指定 Android 的 sans-serif 字体族，避免 Xiaomi HyperOS 等系统把默认字体加粗 /
 * 替换后，Fabric 测量用的 Typeface.DEFAULT 和实际渲染字体不一致，导致最后几个字
 * 被换到看不见的第二行（表现为「缺字」）。
 */
export function Text(props: TextProps) {
  return <RNText {...props} style={[styles.base, props.style]} />;
}

const styles = StyleSheet.create({
  base: Platform.OS === 'android' ? { fontFamily: 'sans-serif' } : {},
});
