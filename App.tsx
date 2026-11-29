import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View, useColorScheme } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { EntrySheet } from './src/EntrySheet';
import { AssetsScreen } from './src/screens/Assets';
import { ImportScreen } from './src/screens/Import';
import { LedgerScreen } from './src/screens/Ledger';
import { CategoriesScreen } from './src/screens/Manage';
import { SettingsScreen } from './src/screens/Settings';
import { StatsScreen } from './src/screens/Stats';
import { StoreProvider, useStore } from './src/store';
import { dark, light } from './src/theme';
import { Txn } from './src/types';
import { ThemeProvider, useTheme } from './src/ui';

type TabKey = 'ledger' | 'assets' | 'stats';

const TABS: {
  key: TabKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  active: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: 'ledger', label: '账本', icon: 'book-outline', active: 'book' },
  { key: 'assets', label: '资产', icon: 'layers-outline', active: 'layers' },
  { key: 'stats', label: '统计', icon: 'bar-chart-outline', active: 'bar-chart' },
];

export default function App() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <Themed />
      </StoreProvider>
    </SafeAreaProvider>
  );
}

function Themed() {
  const { data, ready } = useStore();
  const scheme = useColorScheme();
  const mode = data.settings.theme === 'system' ? scheme ?? 'light' : data.settings.theme;
  const t = mode === 'dark' ? dark : light;
  return (
    <ThemeProvider value={t}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      {ready ? (
        <Root />
      ) : (
        <View style={{ flex: 1, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={t.primary} />
        </View>
      )}
    </ThemeProvider>
  );
}

function Root() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { restoreTxn } = useStore();
  const [tab, setTab] = useState<TabKey>('ledger');
  const [sub, setSub] = useState<null | 'categories' | 'import' | 'settings'>(null);
  const [entryOpen, setEntryOpen] = useState(false);
  const [entryTxn, setEntryTxn] = useState<Txn | null>(null);
  const [deleted, setDeleted] = useState<Txn | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const openEntry = (txn?: Txn) => {
    setEntryTxn(txn ?? null);
    setEntryOpen(true);
  };

  const handleDeleted = (txn: Txn) => {
    setDeleted(txn);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setDeleted(null), 5000);
  };

  if (sub === 'categories') return <CategoriesScreen onBack={() => setSub(null)} />;
  if (sub === 'import') return <ImportScreen onBack={() => setSub(null)} />;
  if (sub === 'settings') {
    return (
      <SettingsScreen
        onBack={() => setSub(null)}
        onOpenCategories={() => setSub('categories')}
        onOpenImport={() => setSub('import')}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      {tab === 'ledger' ? (
        <LedgerScreen onOpenEntry={openEntry} onOpenSettings={() => setSub('settings')} />
      ) : tab === 'assets' ? (
        <AssetsScreen onOpenSettings={() => setSub('settings')} />
      ) : (
        <StatsScreen onOpenSettings={() => setSub('settings')} />
      )}

      <TabBar tab={tab} onChange={setTab} onAdd={() => openEntry()} />

      {deleted ? (
        <View
          style={{
            position: 'absolute',
            left: 20,
            right: 20,
            bottom: insets.bottom + 104,
            backgroundColor: t.text,
            borderRadius: 12,
            paddingVertical: 12,
            paddingHorizontal: 16,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <Text style={{ color: t.bg, flex: 1, fontSize: 13 }}>已删除一笔记录</Text>
          <Pressable
            onPress={() => {
              restoreTxn(deleted);
              setDeleted(null);
            }}
            hitSlop={8}
          >
            <Text style={{ color: t.primary, fontWeight: '700', fontSize: 13 }}>撤销</Text>
          </Pressable>
        </View>
      ) : null}

      <EntrySheet
        visible={entryOpen}
        txn={entryTxn}
        onClose={() => setEntryOpen(false)}
        onDeleted={handleDeleted}
      />
    </View>
  );
}

/**
 * 底部导航：左侧圆角长条里放三个 Tab，右侧一个圆形「新增记账」按钮。
 * 参考 iCost：选中项是条内的浅色胶囊 + 主色图标/文字。
 */
function TabBar({
  tab,
  onChange,
  onAdd,
}: {
  tab: TabKey;
  onChange: (t: TabKey) => void;
  onAdd: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        position: 'absolute',
        left: 12,
        right: 12,
        bottom: Math.max(insets.bottom, 10),
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
      }}
    >
      <View
        style={{
          flex: 1,
          height: 62,
          flexDirection: 'row',
          alignItems: 'center',
          padding: 6,
          borderRadius: 31,
          backgroundColor: t.card,
          shadowColor: '#000',
          shadowOpacity: 0.08,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        }}
      >
        {TABS.map((item) => {
          const active = item.key === tab;
          return (
            <Pressable
              key={item.key}
              onPress={() => onChange(item.key)}
              style={{
                flex: 1,
                height: '100%',
                borderRadius: 25,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 1,
                backgroundColor: active ? t.card2 : 'transparent',
              }}
            >
              <Ionicons
                name={active ? item.active : item.icon}
                size={21}
                color={active ? t.primary : t.text}
              />
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: active ? '600' : '400',
                  color: active ? t.primary : t.text,
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        onPress={onAdd}
        accessibilityRole="button"
        accessibilityLabel="记一笔"
        style={({ pressed }) => ({
          width: 62,
          height: 62,
          borderRadius: 31,
          backgroundColor: t.card,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.75 : 1,
          shadowColor: '#000',
          shadowOpacity: 0.08,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        })}
      >
        <Ionicons name="add" size={30} color={t.text} />
      </Pressable>
    </View>
  );
}
