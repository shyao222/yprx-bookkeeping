import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  LayoutAnimation,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, Divider, Header, RoundIcon, Screen, useTheme } from '../ui';
import { useStore } from '../store';
import { Category } from '../types';
import { COLOR_CHOICES, ICON_CHOICES } from '../seed';
import { childrenOf } from '../utils';

type EditorTarget = { category: Category | null; parent: Category | null; type: 'expense' | 'income' };

export function CategoriesScreen({ onBack }: { onBack: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, addCategory, updateCategory, removeCategory, moveCategory } = useStore();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [target, setTarget] = useState<EditorTarget | null>(null);
  /** 排序模式：显示一级、二级分类的上下移动按钮 */
  const [sorting, setSorting] = useState(false);

  const move = (id: string, dir: -1 | 1) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    moveCategory(id, dir);
  };

  const groups: { type: 'expense' | 'income'; title: string }[] = [
    { type: 'expense', title: '支出分类' },
    { type: 'income', title: '收入分类' },
  ];

  return (
    <Screen>
      <Header
        title="分类管理"
        left={
          <Pressable onPress={onBack} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={t.text} />
          </Pressable>
        }
        right={
          <Pressable onPress={() => setSorting((v) => !v)} hitSlop={10}>
            <Text style={{ fontSize: 15, fontWeight: '600', color: t.primary }}>
              {sorting ? '完成' : '排序'}
            </Text>
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        {groups.map((g) => {
          const roots = data.categories
            .filter((c) => c.type === g.type && !c.parentId && !c.archived)
            .sort((a, b) => a.sort - b.sort);
          return (
            <View key={g.type} style={{ paddingHorizontal: 16, marginTop: 12 }}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 8,
                  paddingHorizontal: 4,
                }}
              >
                <Text style={{ fontSize: 13, color: t.sub }}>{g.title}</Text>
                <Pressable
                  onPress={() => setTarget({ category: null, parent: null, type: g.type })}
                  hitSlop={8}
                >
                  <Ionicons name="add" size={20} color={t.primary} />
                </Pressable>
              </View>

              <Card style={{ padding: 0, overflow: 'hidden' }}>
                {roots.map((root, i) => {
                  const kids = childrenOf(data, root.id);
                  const open = !!expanded[root.id];
                  return (
                    <View key={root.id}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 }}>
                        <Pressable
                          onPress={() => {
                            if (sorting) {
                              if (kids.length) {
                                LayoutAnimation.configureNext(
                                  LayoutAnimation.Presets.easeInEaseOut,
                                );
                                setExpanded((prev) => ({ ...prev, [root.id]: !prev[root.id] }));
                              }
                              return;
                            }
                            if (kids.length) {
                              // 有二级分类时，点一级分类就是展开 / 收起图标
                              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                              setExpanded((prev) => ({ ...prev, [root.id]: !prev[root.id] }));
                            } else {
                              setTarget({ category: root, parent: null, type: root.type });
                            }
                          }}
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
                        {sorting ? (
                          <>
                            <SortButton
                              icon="chevron-up"
                              disabled={i === 0}
                              onPress={() => move(root.id, -1)}
                            />
                            <SortButton
                              icon="chevron-down"
                              disabled={i === roots.length - 1}
                              onPress={() => move(root.id, 1)}
                            />
                            {kids.length ? (
                              <Pressable
                                onPress={() => {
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
                            ) : null}
                          </>
                        ) : kids.length ? (
                          <>
                            <Pressable
                              onPress={() => setTarget({ category: root, parent: null, type: root.type })}
                              hitSlop={8}
                              accessibilityRole="button"
                              accessibilityLabel="编辑一级分类"
                              style={{ padding: 6 }}
                            >
                              <Ionicons name="create-outline" size={16} color={t.sub} />
                            </Pressable>
                            <Pressable
                              onPress={() => {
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
                        <View style={styles.kidGrid}>
                          {kids.map((kid, kidIndex) => (
                            <View key={kid.id} style={styles.kidCell}>
                              <Pressable
                                onPress={() => {
                                  if (sorting) return;
                                  setTarget({ category: kid, parent: root, type: kid.type });
                                }}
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
                              {sorting ? (
                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                  <SortButton
                                    icon="chevron-up"
                                    small
                                    disabled={kidIndex === 0}
                                    onPress={() => move(kid.id, -1)}
                                  />
                                  <SortButton
                                    icon="chevron-down"
                                    small
                                    disabled={kidIndex === kids.length - 1}
                                    onPress={() => move(kid.id, 1)}
                                  />
                                </View>
                              ) : null}
                            </View>
                          ))}
                          {sorting ? null : (
                            <Pressable
                              onPress={() =>
                                setTarget({ category: null, parent: root, type: root.type })
                              }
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
                    </View>
                  );
                })}
              </Card>
            </View>
          );
        })}
        <Text style={{ textAlign: 'center', color: t.sub, fontSize: 11, marginTop: 20 }}>
          {sorting
            ? '点上下箭头调整一级、二级分类顺序；完成后点右上角「完成」'
            : '点一级分类展开二级图标；点右上角「排序」可调整顺序'}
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
        onMove={(dir) => target?.category && moveCategory(target.category.id, dir)}
      />
    </Screen>
  );
}

function SortButton({
  icon,
  onPress,
  disabled,
  small,
}: {
  icon: 'chevron-up' | 'chevron-down';
  onPress: () => void;
  disabled?: boolean;
  small?: boolean;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      hitSlop={small ? 4 : 8}
      accessibilityRole="button"
      accessibilityLabel={icon === 'chevron-up' ? '上移' : '下移'}
      style={{ padding: small ? 4 : 6, opacity: disabled ? 0.25 : 1 }}
    >
      <Ionicons name={icon} size={small ? 15 : 18} color={t.primary} />
    </Pressable>
  );
}

function CategoryEditor({
  target,
  onClose,
  onSave,
  onAddChild,
  onDelete,
  onMove,
}: {
  target: EditorTarget | null;
  onClose: () => void;
  onSave: (p: { name: string; type: 'expense' | 'income'; icon: string; color: string }) => void;
  onAddChild: () => void;
  onDelete: () => void;
  onMove: (dir: -1 | 1) => void;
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
            <Pressable onPress={onClose} hitSlop={10}>
              <Text style={{ fontSize: 15, color: t.sub }}>取消</Text>
            </Pressable>
            <Text style={{ fontSize: 16, fontWeight: '600', color: t.text }}>{title}</Text>
            <Pressable
              onPress={() => name.trim() && onSave({ name: name.trim(), type, icon, color })}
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
                    onPress={() => setType(v)}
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
                      onPress={() => setIcon(i.name)}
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
                  <Pressable key={c} onPress={() => setColor(c)}>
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
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button title="上移" kind="ghost" style={{ flex: 1, height: 42 }} onPress={() => onMove(-1)} />
                  <Button title="下移" kind="ghost" style={{ flex: 1, height: 42 }} onPress={() => onMove(1)} />
                </View>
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
