import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card, Divider, Header, RowItem, Screen, useTheme } from '../ui';
import { useStore } from '../store';

/**
 * 记账偏好：从记账界面右上角的齿轮进入，也可以在设置里进入。
 * 目前包含「记账时间精确到分钟」和「分类管理」。
 */
export function PreferencesPanel({ onOpenCategories }: { onOpenCategories: () => void }) {
  const t = useTheme();
  const { data, setSettings } = useStore();
  const minute = data.settings.timePrecision === 'minute';
  const categoryCount = data.categories.filter((c) => !c.archived).length;

  return (
    <View>
      <Text style={{ fontSize: 12, color: t.sub, marginBottom: 8, paddingHorizontal: 4 }}>记账</Text>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 16,
            paddingVertical: 13,
          }}
        >
          <View style={{ width: 28 }}>
            <Ionicons name="time-outline" size={19} color={t.sub} />
          </View>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={{ fontSize: 15, color: t.text }}>记账时间精确到分钟</Text>
            <Text style={{ fontSize: 11, color: t.sub, marginTop: 3, lineHeight: 16 }}>
              开启后账本和账户详情显示时:分，记账时可以选具体时间
            </Text>
          </View>
          <Switch
            value={minute}
            onValueChange={(v) => setSettings({ timePrecision: v ? 'minute' : 'day' })}
            trackColor={{ false: t.line, true: t.primary }}
            thumbColor="#FFFFFF"
            ios_backgroundColor={t.line}
          />
        </View>
        <Divider />
        <RowItem
          icon="pricetags-outline"
          title="分类管理"
          value={`${categoryCount} 个`}
          onPress={onOpenCategories}
        />
      </Card>

      <Text style={{ fontSize: 11, color: t.sub, lineHeight: 17, marginTop: 12, paddingHorizontal: 4 }}>
        关闭时间精度时，账本按天展示；打开后按分钟展示。分类管理可以调整一级、二级分类的图标和顺序。
      </Text>
    </View>
  );
}

export function PreferencesScreen({
  onBack,
  onOpenCategories,
}: {
  onBack: () => void;
  onOpenCategories: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <Header
        title="记账偏好"
        left={
          <Pressable onPress={onBack} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={t.text} />
          </Pressable>
        }
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: insets.bottom + 32 }}
      >
        <PreferencesPanel onOpenCategories={onOpenCategories} />
      </ScrollView>
    </Screen>
  );
}
