import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useRef, useState } from 'react';
import {
  Animated, LayoutAnimation, LayoutChangeEvent, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountAvatar } from '../AccountIcon';
import { AccountEditor } from '../AccountEditor';
import { Card, CircleButton, Divider, Header, Screen, SettingsButton, useTheme } from '../ui';
import { useStore } from '../store';
import { Account } from '../types';
import { accountSubtitle, balances, money } from '../utils';

type LayoutRect = { x: number; y: number; width: number; height: number };
type DragInfo = { id: string; ids: string[]; rect: LayoutRect; startY: number; index: number };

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
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const dragRef = useRef<DragInfo | null>(null);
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

  const resetDrag = () => {
    dragRef.current = null;
    lastDy.current = 0;
    dragPan.setValue({ x: 0, y: 0 });
    setDrag(null);
    setDropIndex(null);
  };

  /** 把手指位置换算成「其他账户之间」的插入位置（0 ~ others.length） */
  const insertIndexFor = (info: DragInfo, dy: number) => {
    const others = info.ids.filter((id) => id !== info.id);
    const py = info.rect.y + info.rect.height / 2 + dy;
    for (let i = 0; i < others.length; i += 1) {
      const rect = layouts.current[others[i]];
      if (!rect) continue;
      if (py < rect.y + rect.height / 2) return i;
    }
    return others.length;
  };

  const beginDrag = (id: string) => {
    if (dragRef.current) return;
    const rect = layouts.current[id];
    if (!rect) return;
    const ids = active.map((a) => a.id);
    dragRef.current = {
      id,
      ids,
      rect,
      startY: touchStartY.current,
      index: ids.indexOf(id),
    };
    lastDy.current = 0;
    dragPan.setValue({ x: 0, y: 0 });
    setDropIndex(null);
    setDrag(id);
    // 松手后的 onPress 不再进入账户详情
    suppressPress.current = true;
  };

  /** 手指移动：整行跟着走，同时更新插入位置指示线 */
  const moveTouch = (pageY: number) => {
    const info = dragRef.current;
    if (!info) return;
    const dy = pageY - info.startY;
    lastDy.current = dy;
    dragPan.setValue({ x: 0, y: dy });
    const idx = insertIndexFor(info, dy);
    setDropIndex((prev) => (prev === idx ? prev : idx));
  };

  /** 松手即排序完成，不需要再点确认 */
  const endDrag = () => {
    const info = dragRef.current;
    if (!info) return;
    const idx = insertIndexFor(info, lastDy.current);
    if (idx !== info.index) {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      moveAccountTo(info.id, idx);
    }
    resetDrag();
  };

  // 拖拽时计算插入位置指示线的 y（其他账户之间）
  const dragOthers = drag ? active.filter((a) => a.id !== drag) : [];
  let dropLineY: number | null = null;
  if (drag && dropIndex !== null && dragOthers.length) {
    if (dropIndex < dragOthers.length) {
      dropLineY = layouts.current[dragOthers[dropIndex].id]?.y ?? null;
    } else {
      const last = layouts.current[dragOthers[dragOthers.length - 1].id];
      dropLineY = last ? last.y + last.height : null;
    }
  }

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
          <Card style={{ padding: 0 }}>
            {active.map((a, i) => {
              const dragging = drag === a.id;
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
                  <AccountRow
                    account={a}
                    balance={bal[a.id] ?? 0}
                    onPress={() => {
                      if (suppressPress.current) {
                        suppressPress.current = false;
                        return;
                      }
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
            {dropLineY !== null ? (
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: 12,
                  right: 12,
                  top: Math.max(0, dropLineY - 1.5),
                  height: 3,
                  borderRadius: 2,
                  backgroundColor: t.primary,
                  zIndex: 30,
                  elevation: 30,
                }}
              />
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
