import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useRef, useState } from 'react';
import {
  Animated, LayoutAnimation, LayoutChangeEvent, PanResponderGestureState, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountAvatar } from '../AccountIcon';
import { AccountEditor } from '../AccountEditor';
import { DragHandle } from '../DragHandle';
import { Card, CircleButton, Divider, Header, Screen, SettingsButton, useTheme } from '../ui';
import { useStore } from '../store';
import { Account } from '../types';
import { accountSubtitle, balances, money } from '../utils';

type LayoutRect = { x: number; y: number; width: number; height: number };
type DragInfo = { id: string; ids: string[]; rect: LayoutRect };

export function AssetsScreen({
  onOpenSettings,
  onOpenAccount,
}: {
  onOpenSettings: () => void;
  onOpenAccount: (id: string) => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, addAccount, updateAccount, reorderAccount } = useStore();
  const [creating, setCreating] = useState(false);
  /** 排序模式：长按账户行后出现三根横杠，拖动调整有效账户顺序 */
  const [sorting, setSorting] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  const [drop, setDrop] = useState<string | null>(null);
  const dragRef = useRef<DragInfo | null>(null);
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

  const resetDrag = () => {
    dragRef.current = null;
    dragPan.setValue({ x: 0, y: 0 });
    setDrag(null);
    setDrop(null);
  };

  const findTarget = (info: DragInfo, dy: number) => {
    const px = info.rect.x + info.rect.width / 2;
    const py = info.rect.y + info.rect.height / 2 + dy;
    let nearest = info.id;
    let nearestDist = Number.POSITIVE_INFINITY;
    for (const id of info.ids) {
      const rect = layouts.current[id] ?? (id === info.id ? info.rect : undefined);
      if (!rect) continue;
      if (py >= rect.y && py <= rect.y + rect.height) return id;
      const cy = rect.y + rect.height / 2;
      const d = (cy - py) * (cy - py) + (px - (rect.x + rect.width / 2)) ** 2;
      if (d < nearestDist) {
        nearestDist = d;
        nearest = id;
      }
    }
    return nearest;
  };

  const beginDrag = (id: string) => {
    if (!sorting) return;
    const rect = layouts.current[id];
    if (!rect) return;
    dragRef.current = { id, ids: active.map((a) => a.id), rect };
    dragPan.setValue({ x: 0, y: 0 });
    setDrop(null);
    setDrag(id);
  };

  const moveDrag = (gs: PanResponderGestureState) => {
    const info = dragRef.current;
    if (!info) return;
    dragPan.setValue({ x: 0, y: gs.dy });
    const target = findTarget(info, gs.dy);
    const next = target === info.id ? null : target;
    setDrop((prev) => (prev === next ? prev : next));
  };

  const endDrag = (gs: PanResponderGestureState) => {
    const info = dragRef.current;
    if (!info) {
      resetDrag();
      return;
    }
    const target = findTarget(info, gs.dy);
    if (target !== info.id) {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      reorderAccount(info.id, target);
    }
    resetDrag();
  };

  const toggleSorting = () => {
    if (sorting) resetDrag();
    setSorting((v) => !v);
  };

  return (
    <Screen>
      <Header
        title="资产"
        right={
          sorting ? (
            <Pressable onPress={toggleSorting} hitSlop={10}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: t.primary }}>完成</Text>
            </Pressable>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <SettingsButton onPress={onOpenSettings} />
              <CircleButton
                icon="add"
                iconSize={24}
                label="新增账户"
                onPress={() => setCreating(true)}
              />
            </View>
          )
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
            <Text style={{ fontSize: 11, color: sorting ? t.primary : t.sub }}>
              {sorting ? '按住三根横杠拖动排序' : '长按账户可调整排序'}
            </Text>
          </View>
          <Card style={{ padding: 0 }}>
            {active.map((a, i) => {
              const dragging = drag === a.id;
              return (
                <Animated.View
                  key={a.id}
                  onLayout={(e) => saveLayout(a.id, e)}
                  style={
                    dragging
                      ? [
                          styles.draggingRow,
                          {
                            backgroundColor: t.card,
                            transform: [{ translateX: dragPan.x }, { translateY: dragPan.y }],
                          },
                        ]
                      : undefined
                  }
                >
                  <View
                    style={{
                      backgroundColor: drop === a.id ? t.primarySoft : 'transparent',
                    }}
                  >
                    <AccountRow
                      account={a}
                      balance={bal[a.id] ?? 0}
                      sorting={sorting}
                      onPress={() => onOpenAccount(a.id)}
                      onLongPress={() => setSorting(true)}
                      handle={
                        <DragHandle
                          active={dragging}
                          onStart={() => beginDrag(a.id)}
                          onMove={moveDrag}
                          onEnd={endDrag}
                          onCancel={resetDrag}
                        />
                      }
                    />
                  </View>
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
                        onPress={() => onOpenAccount(a.id)}
                      />
                    </View>
                    <Pressable
                      onPress={() => updateAccount(a.id, { hidden: false })}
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
                        onPress={() => onOpenAccount(a.id)}
                      />
                    </View>
                    <Pressable
                      onPress={() => updateAccount(a.id, { archived: false, hidden: false })}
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
  sorting,
  handle,
}: {
  account: Account;
  balance: number;
  onPress: () => void;
  onLongPress?: () => void;
  sorting?: boolean;
  handle?: React.ReactNode;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={sorting ? undefined : onPress}
      onLongPress={sorting ? undefined : onLongPress}
      delayLongPress={360}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        opacity: pressed && !sorting ? 0.6 : 1,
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
      {sorting && handle ? (
        <View style={{ marginLeft: 4 }}>{handle}</View>
      ) : (
        <Ionicons name="chevron-forward" size={15} color={t.line} style={{ marginLeft: 4 }} />
      )}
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
