import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useRef, useState } from 'react';
import {
  Animated, Easing, LayoutChangeEvent, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountAvatar } from '../AccountIcon';
import { AccountEditor } from '../AccountEditor';
import { Card, CircleButton, Divider, Header, Screen, SettingsButton, useTheme } from '../ui';
import { useStore } from '../store';
import { tapHaptic } from '../haptics';
import { Account } from '../types';
import { accountSubtitle, balances, money } from '../utils';

type LayoutRect = { x: number; y: number; width: number; height: number };
type DragInfo = {
  id: string;
  ids: string[];
  rect: LayoutRect;
  /** 拖动开始时的其余行位置；拖动中让出空隙后其他行会移动，所以计算插入位置必须用这份快照 */
  rects: Record<string, LayoutRect>;
  startY: number;
  index: number;
};

export function AssetsScreen({
  onOpenSettings,
  onOpenAccount,
}: {
  onOpenSettings: () => void;
  onOpenAccount: (id: string) => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, addAccount, updateAccount, moveAccountTo } = useStore();
  const [creating, setCreating] = useState(false);
  /** 长按账户行直接进入拖拽，松手即完成排序，不需要再点「完成」确认 */
  const [drag, setDrag] = useState<string | null>(null);
  /** 拖动中的布局快照：把所有行改成绝对定位，用位移做平滑让位，避免整行瞬间跳到新位置 */
  const [dragLayout, setDragLayout] = useState<{
    rects: Record<string, LayoutRect>;
    totalHeight: number;
  } | null>(null);
  const dragRef = useRef<DragInfo | null>(null);
  /** 当前空隙位置；变化时触发行位移画 */
  const dropIndexRef = useRef<number | null>(null);
  /** 每行让位时的纵向位移，Animated 驱动，不再依赖 Fabric 上不生效的 LayoutAnimation */
  const shifts = useRef<Record<string, Animated.Value>>({});
  const touchStartY = useRef(0);
  const lastDy = useRef(0);
  /** 长按 / 拖动之后松手不应触发进入账户详情 */
  const suppressPress = useRef(false);
  const layouts = useRef<Record<string, LayoutRect>>({});
  const dragPan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;

  const bal = useMemo(() => balances(data), [data]);
  const active = data.accounts
    .filter((a) => !a.hidden && !a.archived)
    .sort((a, b) => a.sort - b.sort);
  const hidden = data.accounts
    .filter((a) => a.hidden && !a.archived)
    .sort((a, b) => a.sort - b.sort);
  const archived = data.accounts
    .filter((a) => a.archived)
    .sort((a, b) => a.sort - b.sort);

  const total = active.reduce((s, a) => s + (bal[a.id] ?? 0), 0);
  const assets = active.reduce((s, a) => s + Math.max(0, bal[a.id] ?? 0), 0);
  const debts = active.reduce((s, a) => s + Math.min(0, bal[a.id] ?? 0), 0);

  const saveLayout = (id: string, e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    layouts.current[id] = { x, y, width, height };
  };

  const shiftOf = (id: string) => {
    if (!shifts.current[id]) shifts.current[id] = new Animated.Value(0);
    return shifts.current[id];
  };

  const resetDrag = () => {
    const info = dragRef.current;
    if (info) {
      // Animated 的 transform 在改成普通布局后可能还留着最后一帧，先把数值归零
      for (const id of info.ids) shifts.current[id]?.setValue(0);
    }
    dragRef.current = null;
    lastDy.current = 0;
    dragPan.setValue({ x: 0, y: 0 });
    dropIndexRef.current = null;
    setDrag(null);
    setDragLayout(null);
  };

  /** 把手指位置换算成「其他账户之间」的插入位置（0 ~ others.length） */
  const insertIndexFor = (info: DragInfo, dy: number) => {
    const others = info.ids.filter((id) => id !== info.id);
    const py = info.rect.y + info.rect.height / 2 + dy;
    for (let i = 0; i < others.length; i += 1) {
      const rect = info.rects[others[i]];
      if (!rect) continue;
      if (py < rect.y + rect.height / 2) return i;
    }
    return others.length;
  };

  /** 按最终顺序计算每一行应处的 y，再驱动其他行的纵向位移动画 */
  const animateShifts = (info: DragInfo, k: number) => {
    const finalOrder = info.ids.filter((id) => id !== info.id);
    finalOrder.splice(k, 0, info.id);
    let y = 0;
    for (const id of finalOrder) {
      const r = id === info.id ? info.rect : info.rects[id];
      if (!r) continue;
      if (id !== info.id) {
        Animated.timing(shiftOf(id), {
          toValue: y - r.y,
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      }
      y += r.height;
    }
  };

  const beginDrag = (id: string) => {
    if (dragRef.current) return;
    const rect = layouts.current[id];
    if (!rect) return;
    const ids = active.map((a) => a.id);
    const rects: Record<string, LayoutRect> = {};
    for (const a of active) {
      const r = layouts.current[a.id];
      if (r) rects[a.id] = r;
    }
    const index = ids.indexOf(id);
    dragRef.current = {
      id,
      ids,
      rect,
      rects,
      startY: touchStartY.current,
      index,
    };
    lastDy.current = 0;
    dragPan.setValue({ x: 0, y: 0 });
    for (const each of ids) shiftOf(each).setValue(0);
    dropIndexRef.current = index;
    setDragLayout({
      rects,
      totalHeight: Object.values(rects).reduce((m, r) => Math.max(m, r.y + r.height), 0),
    });
    setDrag(id);
    tapHaptic();
    // 松手后的 onPress 不再进入账户详情
    suppressPress.current = true;
  };

  /** 手指移动：整行跟着走，同时让其他行让出插入空隙 */
  const moveTouch = (pageY: number) => {
    const info = dragRef.current;
    if (!info) return;
    const dy = pageY - info.startY;
    lastDy.current = dy;
    dragPan.setValue({ x: 0, y: dy });
    const idx = insertIndexFor(info, dy);
    if (dropIndexRef.current === idx) return;
    dropIndexRef.current = idx;
    // 其他行让出 / 收回空隙时平滑地上下移动
    animateShifts(info, idx);
  };

  /** 松手即排序完成，不需要再点确认 */
  const endDrag = () => {
    const info = dragRef.current;
    if (!info) return;
    const idx = insertIndexFor(info, lastDy.current);
    if (idx !== info.index) {
      moveAccountTo(info.id, idx);
    }
    tapHaptic();
    resetDrag();
  };

  return (
    <Screen>
      <Header
        title="资产"
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <SettingsButton onPress={onOpenSettings} />
            <CircleButton
              icon="add"
              iconSize={24}
              label="新增账户"
              onPress={() => setCreating(true)}
            />
          </View>
        }
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        scrollEnabled={!drag}
        contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
      >
        <View style={{ paddingHorizontal: 16, marginTop: 4 }}>
          <Card style={{ backgroundColor: t.primary, padding: 20 }}>
            <Text style={{ fontSize: 12, color: t.onPrimary, opacity: 0.75 }}>净资产</Text>
            <Text style={{ fontSize: 32, fontWeight: '700', color: t.onPrimary, marginTop: 4 }}>
              {money(total)}
            </Text>
            <View style={{ flexDirection: 'row', marginTop: 14, gap: 32 }}>
              <Text style={{ fontSize: 12, color: t.onPrimary, opacity: 0.85 }}>
                总资产 {money(assets)}
              </Text>
              <Text style={{ fontSize: 12, color: t.onPrimary, opacity: 0.85 }}>
                总负债 {money(Math.abs(debts))}
              </Text>
            </View>
          </Card>
        </View>

        <View style={{ paddingHorizontal: 16, marginTop: 16 }}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 8,
              paddingHorizontal: 4,
            }}
          >
            <Text style={{ fontSize: 12, color: t.sub }}>账户</Text>
          </View>
          <Card style={dragLayout ? { padding: 0, height: dragLayout.totalHeight } : { padding: 0 }}>
            {active.map((a, i) => {
              const dragging = drag === a.id;
              const rowRect = dragLayout?.rects[a.id];
              return (
                <Animated.View
                  key={a.id}
                  onLayout={(e) => saveLayout(a.id, e)}
                  onTouchStart={(e) => {
                    touchStartY.current = e.nativeEvent.pageY;
                    suppressPress.current = false;
                  }}
                  onTouchMove={(e) => {
                    if (dragRef.current) moveTouch(e.nativeEvent.pageY);
                  }}
                  onTouchEnd={() => {
                    if (dragRef.current) endDrag();
                  }}
                  onTouchCancel={() => {
                    if (dragRef.current) resetDrag();
                  }}
                  style={
                    dragLayout && rowRect
                      ? [
                          dragging ? styles.draggingRow : { zIndex: 1 },
                          {
                            position: 'absolute',
                            left: 0,
                            right: 0,
                            top: rowRect.y,
                            backgroundColor: t.card,
                            transform: dragging
                              ? [{ translateX: dragPan.x }, { translateY: dragPan.y }]
                              : [{ translateY: shiftOf(a.id) }],
                          },
                        ]
                      : undefined
                  }
                >
                  <AccountRow
                    account={a}
                    balance={bal[a.id] ?? 0}
                    onPress={() => {
                      if (suppressPress.current) {
                        suppressPress.current = false;
                        return;
                      }
                      tapHaptic();
                      onOpenAccount(a.id);
                    }}
                    onLongPress={() => beginDrag(a.id)}
                  />
                  {i < active.length - 1 ? <Divider /> : null}
                </Animated.View>
              );
            })}
            {active.length === 0 ? (
              <Text style={{ textAlign: 'center', color: t.sub, paddingVertical: 24, fontSize: 13 }}>
                还没有账户，点右上角 + 添加
              </Text>
            ) : null}
          </Card>
        </View>

        {hidden.length > 0 ? (
          <View style={{ paddingHorizontal: 16, marginTop: 18 }}>
            <Text style={{ fontSize: 12, color: t.sub, marginBottom: 8, paddingHorizontal: 4 }}>已隐藏</Text>
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              {hidden.map((a, i) => (
                <View key={a.id}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ flex: 1, opacity: 0.62 }}>
                      <AccountRow
                        account={a}
                        balance={bal[a.id] ?? 0}
                        onPress={() => {
                          tapHaptic();
                          onOpenAccount(a.id);
                        }}
                      />
                    </View>
                    <Pressable
                      onPress={() => {
                        tapHaptic();
                        updateAccount(a.id, { hidden: false });
                      }}
                      hitSlop={10}
                      style={{ paddingHorizontal: 16, paddingVertical: 10 }}
                    >
                      <Text style={{ fontSize: 13, color: t.primary }}>恢复</Text>
                    </Pressable>
                  </View>
                  {i < hidden.length - 1 ? <Divider /> : null}
                </View>
              ))}
            </Card>
          </View>
        ) : null}

        {archived.length > 0 ? (
          <View style={{ paddingHorizontal: 16, marginTop: 18 }}>
            <Text style={{ fontSize: 12, color: t.sub, marginBottom: 8, paddingHorizontal: 4 }}>已归档</Text>
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              {archived.map((a, i) => (
                <View key={a.id}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ flex: 1, opacity: 0.48 }}>
                      <AccountRow
                        account={a}
                        balance={bal[a.id] ?? 0}
                        onPress={() => {
                          tapHaptic();
                          onOpenAccount(a.id);
                        }}
                      />
                    </View>
                    <Pressable
                      onPress={() => {
                        tapHaptic();
                        updateAccount(a.id, { archived: false, hidden: false });
                      }}
                      hitSlop={10}
                      style={{ paddingHorizontal: 16, paddingVertical: 10 }}
                    >
                      <Text style={{ fontSize: 13, color: t.primary }}>恢复</Text>
                    </Pressable>
                  </View>
                  {i < archived.length - 1 ? <Divider /> : null}
                </View>
              ))}
            </Card>
          </View>
        ) : null}

        <Text style={{ textAlign: 'center', color: t.sub, fontSize: 11, marginTop: 20 }}>
          余额 = 初始余额 + 收入 − 支出
        </Text>
      </ScrollView>

      <AccountEditor
        visible={creating}
        account={null}
        onClose={() => setCreating(false)}
        onSave={(payload) => {
          addAccount({ ...payload, hidden: false });
          setCreating(false);
        }}
      />
    </Screen>
  );
}

function AccountRow({
  account,
  balance,
  onPress,
  onLongPress,
}: {
  account: Account;
  balance: number;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={320}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <AccountAvatar type={account.type} bankId={account.bank} size={36} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={{ fontSize: 15, color: t.text }} numberOfLines={1}>
            {account.name}
          </Text>
          {account.archived ? <Tag text="已归档" /> : account.hidden ? <Tag text="已隐藏" /> : null}
        </View>
        <Text style={{ fontSize: 11, color: t.sub, marginTop: 1 }}>{accountSubtitle(account)}</Text>
      </View>
      <Text
        style={{
          fontSize: 15,
          fontWeight: '600',
          color: balance < 0 ? t.expense : t.text,
        }}
      >
        {money(balance)}
      </Text>
      <Ionicons name="chevron-forward" size={15} color={t.line} style={{ marginLeft: 4 }} />
    </Pressable>
  );
}

function Tag({ text }: { text: string }) {
  const t = useTheme();
  return (
    <View style={{ backgroundColor: t.card2, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 }}>
      <Text style={{ fontSize: 9, color: t.sub }}>{text}</Text>
    </View>
  );
}

const styles = {
  draggingRow: {
    zIndex: 10,
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
};
