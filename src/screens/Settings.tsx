import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Alert, Pressable, ScrollView, Share, View } from 'react-native';
import { Text } from '../Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card, Divider, Header, RowItem, Screen, Segmented, useTheme } from '../ui';
import { useStore } from '../store';
import { toCSV } from '../utils';

/**
 * 设置页：由各 Tab 右上角的设置按钮进入。
 * 分类管理、导入账单 CSV、导出 CSV、备份与恢复（独立页面）、外观。
 * 记账偏好只从记账界面右上角进入。
 */
export function SettingsScreen({
  onBack,
  onOpenCategories,
  onOpenImport,
  onOpenBackup,
}: {
  onBack: () => void;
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
              icon="pricetags-outline"
              title="分类管理"
              onPress={onOpenCategories}
            />
            <Divider />
            <RowItem
              icon="cloud-download-outline"
              title="导入账单"
              onPress={onOpenImport}
            />
            <Divider />
            <RowItem
              icon="share-outline"
              title="导出 CSV"
              onPress={exportCsv}
            />
            <Divider />
            <RowItem
              icon="time-outline"
              title="备份与恢复"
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
          一贫如洗 · yprx 1.8.0
        </Text>
        <Text style={{ textAlign: 'center', color: t.sub, fontSize: 11, marginTop: 4 }}>
          数据仅保存在本机
        </Text>
      </ScrollView>
    </Screen>
  );
}
