import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Animated, Easing, GestureResponderEvent, LayoutAnimation, LayoutChangeEvent, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '../Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, CircleButton, Divider, Header, RoundIcon, Screen, useTheme } from '../ui';
import { tapHaptic } from '../haptics';
import { useStore } from '../store';
import { Category } from '../types';
import { COLOR_CHOICES, ICON_CHOICES } from '../seed';
import { childrenOf } from '../utils';

type EditorTarget = { category: Category | null; parent: Category | null; type: 'expense' | 'income' };
type LayoutRect = { x: number; y: number; width: number; height: number };
type DragInfo = {
  key: string;
  kind: 'root' | 'child';
  type: 'expense' | 'income';
  parentId?: string;
  id: string;
  ids: string[];
  rect: LayoutRect;
  /** 拖动开始时的同级位置；其他项让出空隙后会移动，计算插入位置用这份快照 */
  rects: Record<string, LayoutRect>;
};

export function CategoriesScreen({ onBack }: { onBack: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, addCategory, updateCategory, removeCategory, moveCategoryTo } = useStore();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [target, setTarget] = useState<EditorTarget | null>(null);
  /** 当前拖拽信息；长按后直接开始，不再有单独的「排序」模式 */
  const [activeDrag, setActiveDrag] = useState<DragInfo | null>(null);
  const dragRef = useRef<DragInfo | null>(null);
  /** 当前空隙位置；只在变化时触发行位移画 */
  const dropRef = useRef<{ list: string; index: number } | null>(null);
  const layouts = useRef<Record<string, LayoutRect>>({});
  /** 二级网格原始高度：拖动时隐藏「添加」格子后仍保持根分类高度不变 */
  const kidGridHeights = useRef<Record<string, number>>({});
  const dragPan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  /** 一级分类让位位移 */
  const rootShifts = useRef<Record<string, Animated.Value>>({});
  /** 二级分类让位位移（网格可能需要同时移动 x 和 y） */
  const kidShifts = useRef<Record<string, Animated.ValueXY>>({});
  const touchStart = useRef({ x: 0, y: 0 });
  const lastDx = useRef(0);
  const lastDy = useRef(0);
  /** 长按拖动松手后不再触发点击编辑 */
  const suppressPress = useRef(false);

  const groups: { type: 'expense' | 'income'; title: string }[] = [
    { type: 'expense', title: '支出分类' },
    { type: 'income', title: '收入分类' },
  ];

  const rootKey = (type: 'expense' | 'income', id: string) => `r:${type}:${id}`;
  const childKey = (parentId: string, id: string) => `c:${parentId}:${id}`;

  const saveLayout = (key: string, e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    layouts.current[key] = { x, y, width, height };
  };

  const resetDrag = () => {
    const info = dragRef.current;
    if (info) {
      // Animated 的 transform 在改成普通布局后可能还留着最后一帧，先把数值归零
      for (const id of info.ids) {
        if (info.kind === 'root') {
          rootShifts.current[rootKey(info.type, id)]?.setValue(0);
        } else {
          kidShifts.current[childKey(info.parentId ?? '', id)]?.setValue({ x: 0, y: 0 });
        }
      }
    }
    dragRef.current = null;
    dragPan.setValue({ x: 0, y: 0 });
    dropRef.current = null;
    lastDx.current = 0;
    lastDy.current = 0;
    setActiveDrag(null);
  };

  const keyOfSibling = (info: Pick<DragInfo, 'kind' | 'type' | 'parentId'>, id: string) =>
    info.kind === 'root'
      ? rootKey(info.type, id)
      : childKey(info.parentId ?? '', id);

  const listKeyOf = (info: Pick<DragInfo, 'kind' | 'type' | 'parentId'>) =>
    info.kind === 'root' ? `r:${info.type}` : `c:${info.parentId ?? ''}`;

  const rootShiftOf = (key: string) => {
    if (!rootShifts.current[key]) rootShifts.current[key] = new Animated.Value(0);
    return rootShifts.current[key];
  };

  const kidShiftOf = (key: string) => {
    if (!kidShifts.current[key]) {
      kidShifts.current[key] = new Animated.ValueXY({ x: 0, y: 0 });
    }
    return kidShifts.current[key];
  };

  /**
   * 把拖拽位置换算成「同级其他项之间」的插入下标。
   * 一级分类是纵向列表；二级分类是图标网格，按最近的格子判断前后。
   */
  const dropIndexFor = (info: DragInfo, dx: number, dy: number) => {
    const others = info.ids.filter((id) => id !== info.id);
    const px = info.rect.x + info.rect.width / 2 + dx;
    const py = info.rect.y + (info.kind === 'root' ? 27 : info.rect.height / 2) + dy;
    if (info.kind === 'root') {
      for (let i = 0; i < others.length; i += 1) {
        const rect = info.rects[others[i]];
        if (!rect) continue;
        if (py < rect.y + 27) return i;
      }
      return others.length;
    }
    let best = others.length;
    let bestDist = Number.POSITIVE_INFINITY;
    let before = false;
    for (let i = 0; i < others.length; i += 1) {
      const rect = info.rects[others[i]];
      if (!rect) continue;
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      const dist = (px - cx) * (px - cx) + (py - cy) * (py - cy);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
        before = py < cy || (Math.abs(py - cy) < rect.height / 2 && px < cx);
      }
    }
    return best + (before ? 0 : 1);
  };

  /** 一级分类拖动：把其他一级分类平滑移动到最终顺序对应的位置 */
  const animateRootShifts = (info: DragInfo, k: number) => {
    const finalOrder = info.ids.filter((id) => id !== info.id);
    finalOrder.splice(k, 0, info.id);
    let y = 0;
    for (const id of finalOrder) {
      const r = id === info.id ? info.rect : info.rects[id];
      if (!r) continue;
      if (id !== info.id) {
        Animated.timing(rootShiftOf(keyOfSibling(info, id)), {
          toValue: y - r.y,
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      }
      y += r.height;
    }
  };

  /** 二级分类拖动：按图标网格的槽位计算 x / y 位移 */
  const animateChildShifts = (info: DragInfo, k: number) => {
    const slots = info.ids
      .map((id) => info.rects[id])
      .filter((r): r is LayoutRect => !!r)
      .sort((a, b) => a.y - b.y || a.x - b.x);
    const finalOrder = info.ids.filter((id) => id !== info.id);
    finalOrder.splice(k, 0, info.id);
    finalOrder.forEach((id, index) => {
      if (id === info.id) return;
      const original = info.rects[id];
      const slot = slots[index];
      if (!original || !slot) return;
      Animated.timing(kidShiftOf(keyOfSibling(info, id)), {
        toValue: { x: slot.x - original.x, y: slot.y - original.y },
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
  };

  const beginDrag = (info: Omit<DragInfo, 'rect' | 'rects'>) => {
    if (dragRef.current) return;
    const rect = layouts.current[info.key];
    if (!rect) return;
    const rects: Record<string, LayoutRect> = {};
    for (const id of info.ids) {
      const r = layouts.current[keyOfSibling(info, id)];
      if (r) rects[id] = r;
    }
    const full = { ...info, rect, rects };
    const from = info.ids.indexOf(info.id);
    dragRef.current = full;
    lastDx.current = 0;
    lastDy.current = 0;
    dragPan.setValue({ x: 0, y: 0 });
    if (info.kind === 'root') {
      for (const id of info.ids) rootShiftOf(keyOfSibling(info, id)).setValue(0);
    } else {
      for (const id of info.ids) {
        kidShiftOf(keyOfSibling(info, id)).setValue({ x: 0, y: 0 });
      }
    }
    dropRef.current = { list: listKeyOf(info), index: from };
    setActiveDrag(full);
    tapHaptic();
    suppressPress.current = true;
  };

  const moveDragBy = (dx: number, dy: number) => {
    const info = dragRef.current;
    if (!info) return;
    lastDx.current = dx;
    lastDy.current = dy;
    dragPan.setValue({ x: dx, y: dy });
    const list = listKeyOf(info);
    const index = dropIndexFor(info, dx, dy);
    if (dropRef.current && dropRef.current.list === list && dropRef.current.index === index) {
      return;
    }
    dropRef.current = { list, index };
    if (info.kind === 'root') animateRootShifts(info, index);
    else animateChildShifts(info, index);
  };

  const endDragBy = () => {
    const info = dragRef.current;
    if (!info) {
      resetDrag();
      return;
    }
    const targetIndex = dropIndexFor(info, lastDx.current, lastDy.current);
    const from = info.ids.indexOf(info.id);
    if (targetIndex !== from) moveCategoryTo(info.id, targetIndex);
    tapHaptic();
    resetDrag();
  };

  const handleTouchStart = (e: GestureResponderEvent) => {
    touchStart.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    suppressPress.current = false;
  };

  /** 原始触摸事件会从二级分类冒泡到一级分类，只有当前拖拽项对应的那个元素才处理移动 / 松手 */
  const moveDragIf = (key: string, e: GestureResponderEvent) => {
    const info = dragRef.current;
    if (!info || info.key !== key) return;
    moveDragBy(
      e.nativeEvent.pageX - touchStart.current.x,
      e.nativeEvent.pageY - touchStart.current.y,
    );
  };

  const endDragIf = (key: string) => {
    const info = dragRef.current;
    if (!info || info.key !== key) return;
    endDragBy();
  };

  const cancelDragIf = (key: string) => {
    const info = dragRef.current;
    if (!info || info.key !== key) return;
    resetDrag();
  };

  return (
    <Screen>
      <Header
        title="分类管理"
        left={
          <Pressable
            onPress={() => {
              tapHaptic();
              onBack();
            }}
            hitSlop={12}
          >
            <Ionicons name="chevron-back" size={24} color={t.text} />
          </Pressable>
        }
        right={
          <CircleButton
            icon="add"
            iconSize={24}
            size={40}
            label="新增分类"
            onPress={() => setTarget({ category: null, parent: null, type: 'expense' })}
          />
        }
      />
      <ScrollView
        scrollEnabled={!activeDrag}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
      >
        {groups.map((g) => {
          const roots = data.categories
            .filter((c) => c.type === g.type && !c.parentId && !c.archived)
            .sort((a, b) => a.sort - b.sort);
          const rootDragActive = activeDrag?.kind === 'root' && activeDrag.type === g.type;
          const rootTotalHeight =
            rootDragActive && activeDrag
              ? Object.values(activeDrag.rects).reduce((m, r) => Math.max(m, r.y + r.height), 0)
              : undefined;
          return (
            <View key={g.type} style={{ paddingHorizontal: 16, marginTop: 12 }}>
              <View style={{ marginBottom: 8, paddingHorizontal: 4 }}>
                <Text style={{ fontSize: 13, color: t.sub }}>{g.title}</Text>
              </View>

              <Card style={rootDragActive ? { padding: 0, height: rootTotalHeight } : { padding: 0 }}>
                {roots.map((root, i) => {
                  const kids = childrenOf(data, root.id);
                  const open = !!expanded[root.id];
                  const rKey = rootKey(g.type, root.id);
                  const childDragActive =
                    open &&
                    activeDrag?.kind === 'child' &&
                    activeDrag.parentId === root.id;
                  const kidGridHeight = childDragActive
                    ? kidGridHeights.current[root.id] ??
                      Object.values(activeDrag?.rects ?? {}).reduce(
                        (m, r) => Math.max(m, r.y + r.height),
                        0,
                      ) + 10
                    : undefined;
                  const rootInfo = {
                    key: rKey,
                    kind: 'root' as const,
                    type: g.type,
                    id: root.id,
                    ids: roots.map((x) => x.id),
                  };
                  const dragging = activeDrag?.kind === 'root' && activeDrag.id === root.id;
                  const rootRect =
                    rootDragActive && activeDrag
                      ? root.id === activeDrag.id
                        ? activeDrag.rect
                        : activeDrag.rects[root.id]
                      : undefined;
                  return (
                    <Animated.View
                      key={root.id}
                      onLayout={(e) => saveLayout(rKey, e)}
                      onTouchStart={handleTouchStart}
                      onTouchMove={(e) => moveDragIf(rKey, e)}
                      onTouchEnd={() => endDragIf(rKey)}
                      onTouchCancel={() => cancelDragIf(rKey)}
                      style={
                        rootDragActive && rootRect
                          ? [
                              dragging ? styles.draggingRoot : { zIndex: 1 },
                              {
                                position: 'absolute',
                                left: 0,
                                right: 0,
                                top: rootRect.y,
                                backgroundColor: t.card,
                                transform: dragging
                                  ? [
                                      { translateX: dragPan.x },
                                      { translateY: dragPan.y },
                                    ]
                                  : [{ translateY: rootShiftOf(rKey) }],
                              },
                            ]
                          : undefined
                      }
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          paddingHorizontal: 16,
                        }}
                      >
                        <Pressable
                          onPress={() => {
                            if (suppressPress.current) {
                              suppressPress.current = false;
                              return;
                            }
                            tapHaptic();
                            if (kids.length) {
                              // 有二级分类时，点一级分类就是展开 / 收起图标
                              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                              setExpanded((prev) => ({ ...prev, [root.id]: !prev[root.id] }));
                            } else {
                              setTarget({ category: root, parent: null, type: root.type });
                            }
                          }}
                          onLongPress={() => beginDrag(rootInfo)}
                          style={({ pressed }) => ({
                            flex: 1,
                            flexDirection: 'row',
                            alignItems: 'center',
                            paddingVertical: 9,
                            opacity: pressed ? 0.6 : 1,
                          })}
                        >
                          <RoundIcon name={root.icon as any} color={root.color} size={36} iconSize={18} />
                          <Text style={{ flex: 1, marginLeft: 12, fontSize: 15, color: t.text }}>
                            {root.name}
                          </Text>
                          {kids.length ? (
                            <Text style={{ fontSize: 12, color: t.sub, marginRight: 4 }}>{kids.length}</Text>
                          ) : null}
                        </Pressable>
                        {kids.length ? (
                          <>
                            <Pressable
                              onPress={() => {
                                tapHaptic();
                                setTarget({ category: root, parent: null, type: root.type });
                              }}
                              hitSlop={8}
                              accessibilityRole="button"
                              accessibilityLabel="编辑一级分类"
                              style={{ padding: 6 }}
                            >
                              <Ionicons name="create-outline" size={16} color={t.sub} />
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                tapHaptic();
                                LayoutAnimation.configureNext(
                                  LayoutAnimation.Presets.easeInEaseOut,
                                );
                                setExpanded((prev) => ({ ...prev, [root.id]: !prev[root.id] }));
                              }}
                              hitSlop={8}
                              accessibilityRole="button"
                              accessibilityLabel={open ? '收起二级分类' : '展开二级分类'}
                              style={{ padding: 4 }}
                            >
                              <Ionicons
                                name={open ? 'chevron-up' : 'chevron-down'}
                                size={16}
                                color={t.sub}
                              />
                            </Pressable>
                          </>
                        ) : (
                          <Ionicons name="chevron-forward" size={16} color={t.line} />
                        )}
                      </View>

                      {open ? (
                        <View
                          onLayout={(e) => {
                            kidGridHeights.current[root.id] = e.nativeEvent.layout.height;
                          }}
                          style={[styles.kidGrid, childDragActive && { height: kidGridHeight }]}
                        >
                          {kids.map((kid) => {
                            const kKey = childKey(root.id, kid.id);
                            const childInfo = {
                              key: kKey,
                              kind: 'child' as const,
                              type: g.type,
                              parentId: root.id,
                              id: kid.id,
                              ids: kids.map((x) => x.id),
                            };
                            const draggingKid =
                              activeDrag?.kind === 'child' &&
                              activeDrag.parentId === root.id &&
                              activeDrag.id === kid.id;
                            const kidRect =
                              childDragActive && activeDrag
                                ? kid.id === activeDrag.id
                                  ? activeDrag.rect
                                  : activeDrag.rects[kid.id]
                                : undefined;
                            const shift = kidShiftOf(kKey);
                            return (
                              <Animated.View
                                key={kid.id}
                                onLayout={(e) => saveLayout(kKey, e)}
                                onTouchStart={handleTouchStart}
                                onTouchMove={(e) => moveDragIf(kKey, e)}
                                onTouchEnd={() => endDragIf(kKey)}
                                onTouchCancel={() => cancelDragIf(kKey)}
                                style={[
                                  styles.kidCell,
                                  childDragActive &&
                                    kidRect && {
                                      position: 'absolute',
                                      left: kidRect.x,
                                      top: kidRect.y,
                                      width: kidRect.width,
                                      backgroundColor: t.card,
                                      ...(draggingKid ? styles.draggingChild : { zIndex: 1 }),
                                      transform: draggingKid
                                        ? [
                                            { translateX: dragPan.x },
                                            { translateY: dragPan.y },
                                          ]
                                        : [
                                            { translateX: shift.x },
                                            { translateY: shift.y },
                                          ],
                                    },
                                ]}
                              >
                                <Pressable
                                  onPress={() => {
                                    if (suppressPress.current) {
                                      suppressPress.current = false;
                                      return;
                                    }
                                    tapHaptic();
                                    setTarget({ category: kid, parent: root, type: kid.type });
                                  }}
                                  onLongPress={() => beginDrag(childInfo)}
                                  style={{ alignItems: 'center' }}
                                >
                                  <RoundIcon
                                    name={kid.icon as any}
                                    color={kid.color}
                                    size={44}
                                    iconSize={21}
                                  />
                                  <Text
                                    style={{ fontSize: 10.5, color: t.text, marginTop: 4 }}
                                    numberOfLines={1}
                                  >
                                    {kid.name}
                                  </Text>
                                </Pressable>
                              </Animated.View>
                            );
                          })}
                          {childDragActive ? null : (
                            <Pressable
                              onPress={() => {
                                tapHaptic();
                                setTarget({ category: null, parent: root, type: root.type });
                              }}
                              style={styles.kidCell}
                            >
                              <View
                                style={{
                                  width: 44,
                                  height: 44,
                                  borderRadius: 22,
                                  borderWidth: 1.5,
                                  borderStyle: 'dashed',
                                  borderColor: t.line,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <Ionicons name="add" size={20} color={t.primary} />
                              </View>
                              <Text style={{ fontSize: 10.5, color: t.sub, marginTop: 4 }}>添加</Text>
                            </Pressable>
                          )}
                        </View>
                      ) : null}

                      {i < roots.length - 1 || open ? <Divider /> : null}
                    </Animated.View>
                  );
                })}
              </Card>
            </View>
          );
        })}
        <Text style={{ textAlign: 'center', color: t.sub, fontSize: 11, marginTop: 20 }}>
          长按一级分类或二级分类直接拖动排序；点一级分类展开二级图标
        </Text>
      </ScrollView>

      <CategoryEditor
        target={target}
        onClose={() => setTarget(null)}
        onSave={(payload) => {
          if (!target) return;
          if (target.category) updateCategory(target.category.id, payload);
          else addCategory({ ...payload, parentId: target.parent?.id });
          if (target.parent) setExpanded((prev) => ({ ...prev, [target.parent!.id]: true }));
          setTarget(null);
        }}
        onAddChild={() => {
          if (!target?.category) return;
          setTarget({ category: null, parent: target.category, type: target.category.type });
        }}
        onDelete={() => {
          if (!target?.category) return;
          const result = removeCategory(target.category.id);
          setTarget(null);
          if (result === 'archived') Alert.alert('已归档', '该分类已有记录，已从选单中隐藏');
        }}
      />
    </Screen>
  );
}

function CategoryEditor({
  target,
  onClose,
  onSave,
  onAddChild,
  onDelete,
}: {
  target: EditorTarget | null;
  onClose: () => void;
  onSave: (p: { name: string; type: 'expense' | 'income'; icon: string; color: string }) => void;
  onAddChild: () => void;
  onDelete: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const visible = target !== null;
  const category = target?.category ?? null;
  const parent = target?.parent ?? null;

  const [name, setName] = useState('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [icon, setIcon] = useState('ellipsis-horizontal');
  const [color, setColor] = useState(COLOR_CHOICES[0]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!target) return;
    setName(category?.name ?? '');
    setType(category?.type ?? target.type);
    setIcon(category?.icon ?? parent?.icon ?? 'ellipsis-horizontal');
    setColor(category?.color ?? parent?.color ?? COLOR_CHOICES[0]);
    setSearch('');
  }, [target?.category?.id, target?.parent?.id, visible]);

  const icons = useMemo(() => {
    const q = search.trim();
    if (!q) return ICON_CHOICES;
    return ICON_CHOICES.filter((i) => i.label.includes(q) || i.name.includes(q));
  }, [search]);

  const title = category ? '编辑分类' : parent ? '新建子分类' : '新建分类';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            backgroundColor: t.card,
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            paddingTop: 16,
            paddingBottom: insets.bottom + 16,
            maxHeight: '88%',
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              paddingHorizontal: 20,
              alignItems: 'center',
            }}
          >
            <Pressable
              onPress={() => {
                tapHaptic();
                onClose();
              }}
              hitSlop={10}
            >
              <Text style={{ fontSize: 15, color: t.sub }}>取消</Text>
            </Pressable>
            <Text style={{ fontSize: 16, fontWeight: '600', color: t.text }}>{title}</Text>
            <Pressable
              onPress={() => {
                if (!name.trim()) return;
                tapHaptic();
                onSave({ name: name.trim(), type, icon, color });
              }}
              hitSlop={10}
              disabled={!name.trim()}
            >
              <Text style={{ fontSize: 15, fontWeight: '600', color: name.trim() ? t.primary : t.sub }}>
                保存
              </Text>
            </Pressable>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" style={{ marginTop: 14 }}>
            <View style={{ paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <RoundIcon name={icon as any} color={color} size={44} iconSize={22} />
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="分类名称"
                placeholderTextColor={t.sub}
                maxLength={8}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: 12,
                  backgroundColor: t.card2,
                  paddingHorizontal: 12,
                  color: t.text,
                  fontSize: 15,
                }}
              />
            </View>

            {!category && !parent ? (
              <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 20, marginTop: 12 }}>
                {(['expense', 'income'] as const).map((v) => (
                  <Pressable
                    key={v}
                    onPress={() => {
                      tapHaptic();
                      setType(v);
                    }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: type === v ? t.primarySoft : t.card2,
                    }}
                  >
                    <Text style={{ fontSize: 13, color: type === v ? t.primary : t.sub }}>
                      {v === 'expense' ? '支出' : '收入'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            <View style={{ paddingHorizontal: 20, marginTop: 16 }}>
              <Text style={{ fontSize: 12, color: t.sub, marginBottom: 8 }}>图标</Text>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: t.card2,
                  borderRadius: 10,
                  paddingHorizontal: 10,
                  height: 36,
                }}
              >
                <Ionicons name="search" size={14} color={t.sub} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="搜索图标"
                  placeholderTextColor={t.sub}
                  style={{ flex: 1, marginLeft: 6, fontSize: 13, color: t.text, padding: 0 }}
                />
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
                {icons.map((i) => {
                  const active = i.name === icon;
                  return (
                    <Pressable
                      key={i.name}
                      onPress={() => {
                        tapHaptic();
                        setIcon(i.name);
                      }}
                      style={{ width: '12.5%', alignItems: 'center', paddingVertical: 8 }}
                    >
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 19,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: active ? `${color}22` : t.card2,
                          borderWidth: 1.5,
                          borderColor: active ? color : 'transparent',
                        }}
                      >
                        <Ionicons name={i.name as any} size={18} color={active ? color : t.sub} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ paddingHorizontal: 20, marginTop: 8 }}>
              <Text style={{ fontSize: 12, color: t.sub, marginBottom: 8 }}>颜色</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {COLOR_CHOICES.map((c) => (
                  <Pressable
                    key={c}
                    onPress={() => {
                      tapHaptic();
                      setColor(c);
                    }}
                  >
                    <View
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 14,
                        backgroundColor: c,
                        borderWidth: 2,
                        borderColor: c === color ? t.text : 'transparent',
                      }}
                    />
                  </Pressable>
                ))}
              </View>
            </View>

            {category ? (
              <View style={{ paddingHorizontal: 20, marginTop: 20, gap: 10 }}>
                {!category.parentId ? (
                  <Button
                    title="添加子分类"
                    kind="ghost"
                    style={{ height: 42 }}
                    icon="add"
                    onPress={onAddChild}
                  />
                ) : null}
                <Button
                  title="删除分类"
                  kind="danger"
                  style={{ height: 42 }}
                  icon="trash-outline"
                  onPress={() =>
                    Alert.alert('删除分类？', '已有记录的分类会被归档', [
                      { text: '取消', style: 'cancel' },
                      { text: '删除', style: 'destructive', onPress: onDelete },
                    ])
                  }
                />
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  draggingRoot: {
    zIndex: 10,
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  draggingChild: {
    zIndex: 10,
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
  },
  kidGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 8,
    paddingBottom: 10,
    paddingTop: 2,
  },
  kidCell: {
    width: '19.8%',
    alignItems: 'center',
    paddingVertical: 7,
  },
});
