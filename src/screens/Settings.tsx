import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Alert, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card, Divider, Header, RowItem, Screen, Segmented, useTheme } from '../ui';
import { useStore } from '../store';
import { toCSV } from '../utils';

/**
 * 设置页：由各 Tab 右上角的「我的」按钮进入。
 * 分类管理、导入账单 CSV、导出 CSV、备份与恢复（独立页面）、外观。
 */
export function SettingsScreen({
  onBack,
  onOpenPrefs,
  onOpenCategories,
  onOpenImport,
  onOpenBackup,
}: {
  onBack: () => void;
  onOpenPrefs: () => void;
  onOpenCategories: () => void;
  onOpenImport: () => void;
  onOpenBackup: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, setSettings } = useStore();

  const exportCsv = async () => {
    try {
      await Share.share({ message: toCSV(data), title: 'yprx CSV' });
    } catch (e) {
      Alert.alert('导出失败', String((e as Error)?.message ?? e));
    }
  };

  return (
    <Screen>
      <Header
        title="设置"
        left={
          <Pressable onPress={onBack} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={t.text} />
          </Pressable>
        }
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      >
        <View style={{ paddingHorizontal: 16, marginTop: 4 }}>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            <RowItem
              icon="options-outline"
              title="记账偏好"
              value={data.settings.timePrecision === 'minute' ? '时间到分钟' : '只记日期'}
              onPress={onOpenPrefs}
            />
            <Divider />
            <RowItem
              icon="pricetags-outline"
              title="分类管理"
              value={`${data.categories.filter((c) => !c.archived).length} 个`}
              onPress={onOpenCategories}
            />
            <Divider />
            <RowItem
              icon="cloud-download-outline"
              title="导入账单"
              value="CSV"
              onPress={onOpenImport}
            />
            <Divider />
            <RowItem
              icon="share-outline"
              title="导出 CSV"
              value={`${data.txns.length} 笔`}
              onPress={exportCsv}
            />
            <Divider />
            <RowItem
              icon="time-outline"
              title="备份与恢复"
              value={data.settings.backup.auto ? '自动 · 本机' : '手动 · 本机'}
              onPress={onOpenBackup}
            />
          </Card>
        </View>

        <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
          <Card>
            <Text style={{ fontSize: 14, fontWeight: '600', color: t.text, marginBottom: 12 }}>
              外观
            </Text>
            <Segmented
              value={data.settings.theme}
              onChange={(v) => setSettings({ theme: v })}
              options={[
                { value: 'system', label: '跟随系统' },
                { value: 'light', label: '浅色' },
                { value: 'dark', label: '深色' },
              ]}
            />
          </Card>
        </View>

        <Text style={{ textAlign: 'center', color: t.sub, fontSize: 12, marginTop: 24 }}>
          一贫如洗 · yprx 1.6.0
        </Text>
        <Text style={{ textAlign: 'center', color: t.sub, fontSize: 11, marginTop: 4 }}>
          数据仅保存在本机
        </Text>
      </ScrollView>
    </Screen>
  );
}
