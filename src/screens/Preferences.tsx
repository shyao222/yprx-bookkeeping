import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { Text } from '../Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card, Divider, Header, RowItem, Screen, useTheme } from '../ui';
import { useStore } from '../store';
import { selectHaptic, tapHaptic } from '../haptics';

/**
 * 记账偏好：从记账界面右上角的齿轮进入。
 * 包含「分类管理」和「记账时间精确到分钟」。
 */
export function PreferencesPanel({ onOpenCategories }: { onOpenCategories: () => void }) {
  const t = useTheme();
  const { data, setSettings } = useStore();
  const minute = data.settings.timePrecision === 'minute';

  return (
    <View>
      <Text style={{ fontSize: 12, color: t.sub, marginBottom: 8, paddingHorizontal: 4 }}>记账</Text>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <RowItem icon="pricetags-outline" title="分类管理" onPress={onOpenCategories} />
        <Divider />
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 16,
            paddingVertical: 14,
          }}
        >
          <View style={{ width: 28 }}>
            <Ionicons name="time-outline" size={19} color={t.sub} />
          </View>
          <Text style={{ flex: 1, fontSize: 15, color: t.text }}>记账时间精确到分钟</Text>
          <Switch
            value={minute}
            onValueChange={(v) => {
              selectHaptic();
              setSettings({ timePrecision: v ? 'minute' : 'day' });
            }}
            trackColor={{ false: t.line, true: t.primary }}
            thumbColor="#FFFFFF"
            ios_backgroundColor={t.line}
          />
        </View>
      </Card>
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
        title="记账偏好设置"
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
