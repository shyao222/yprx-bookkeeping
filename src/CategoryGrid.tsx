import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { tapHaptic } from './haptics';
import { Category } from './types';
import { RoundIcon, useTheme } from './ui';

/**
 * 图标网格里的一格：圆形图标 + 一行名称。
 * 一级分类、二级分类、筛选里的「全部」以及记账页的「设置」都用同一个样式。
 */
export function IconCell({
  icon,
  color,
  label,
  active,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={() => {
        tapHaptic();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.cell}
    >
      <View
        style={{
          borderRadius: 999,
          padding: 2,
          borderWidth: 2,
          borderColor: active ? color : 'transparent',
        }}
      >
        <RoundIcon name={icon} color={color} size={40} iconSize={20} />
      </View>
      <Text
        style={{
          fontSize: 10.5,
          marginTop: 3,
          color: active ? t.text : t.sub,
          fontWeight: active ? '600' : '400',
        }}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** 两级分类选择用的图标网格（一级分类或某个一级分类下的二级分类） */
export function CategoryGrid({
  items,
  selectedId,
  expandedId,
  onPress,
  leading,
  trailing,
}: {
  items: Category[];
  selectedId?: string;
  /** 当前展开显示二级分类的一级分类（和 selectedId 分开，避免误以为已选中） */
  expandedId?: string;
  onPress: (category: Category) => void;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
}) {
  return (
    <View style={styles.grid}>
      {leading}
      {items.map((c) => (
        <IconCell
          key={c.id}
          icon={c.icon as keyof typeof Ionicons.glyphMap}
          color={c.color}
          label={c.name}
          active={c.id === selectedId || c.id === expandedId}
          onPress={() => onPress(c)}
        />
      ))}
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  cell: {
    width: '19.8%',
    alignItems: 'center',
    paddingVertical: 6,
  },
});
