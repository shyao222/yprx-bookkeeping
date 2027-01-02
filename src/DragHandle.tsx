import { Ionicons } from '@expo/vector-icons';
import React, { useRef } from 'react';
import { PanResponder, PanResponderGestureState, View } from 'react-native';
import { tapHaptic } from './haptics';
import { useTheme } from './ui';

/**
 * 三根横杠拖拽把手：按住后上下 / 斜向拖动调整同级顺序。
 * 分类管理和资产账户排序共用。
 */
export function DragHandle({
  active,
  small,
  onStart,
  onMove,
  onEnd,
  onCancel,
}: {
  active?: boolean;
  small?: boolean;
  onStart: () => void;
  onMove: (gs: PanResponderGestureState) => void;
  onEnd: (gs: PanResponderGestureState) => void;
  onCancel: () => void;
}) {
  const t = useTheme();
  const latest = useRef({ onStart, onMove, onEnd, onCancel });
  latest.current = { onStart, onMove, onEnd, onCancel };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        tapHaptic();
        latest.current.onStart();
      },
      onPanResponderMove: (_e, gs) => latest.current.onMove(gs),
      onPanResponderRelease: (_e, gs) => {
        tapHaptic();
        latest.current.onEnd(gs);
      },
      onPanResponderTerminate: () => latest.current.onCancel(),
    }),
  ).current;

  return (
    <View
      {...pan.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="按住拖动排序"
      style={{
        padding: small ? 4 : 8,
        borderRadius: 14,
        backgroundColor: active ? t.primarySoft : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name="reorder-three" size={small ? 20 : 24} color={active ? t.primary : t.sub} />
    </View>
  );
}
