import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { EntrySheet } from './src/EntrySheet';
import { AssetsScreen } from './src/screens/Assets';
import { ImportScreen } from './src/screens/Import';
import { LedgerScreen } from './src/screens/Ledger';
import { CategoriesScreen } from './src/screens/Manage';
import { MeScreen } from './src/screens/Me';
import { StatsScreen } from './src/screens/Stats';
import { StoreProvider, useStore } from './src/store';
import { dark, light } from './src/theme';
import { Txn } from './src/types';
import { ThemeProvider, useTheme } from './src/ui';

type TabKey = 'ledger' | 'stats' | 'assets' | 'me';

const TABS: {
  key: TabKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  active: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: 'ledger', label: '记账', icon: 'book-outline', active: 'book' },
  { key: 'stats', label: '统计', icon: 'pie-chart-outline', active: 'pie-chart' },
  { key: 'assets', label: '资产', icon: 'wallet-outline', active: 'wallet' },
  { key: 'me', label: '我的', icon: 'person-outline', active: 'person' },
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
  const [sub, setSub] = useState<null | 'categories' | 'import'>(null);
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

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      {tab === 'ledger' ? (
        <LedgerScreen onOpenEntry={openEntry} />
      ) : tab === 'stats' ? (
        <StatsScreen />
      ) : tab === 'assets' ? (
        <AssetsScreen />
      ) : (
        <MeScreen
          onOpenCategories={() => setSub('categories')}
          onOpenImport={() => setSub('import')}
        />
      )}

      {tab === 'ledger' && (
        <Pressable
          onPress={() => openEntry()}
          style={({ pressed }) => ({
            position: 'absolute',
            right: 20,
            bottom: insets.bottom + 72,
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: t.primary,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.85 : 1,
            shadowColor: t.primary,
            shadowOpacity: 0.35,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 6 },
            elevation: 6,
          })}
        >
          <Ionicons name="add" size={30} color={t.onPrimary} />
        </Pressable>
      )}

      <TabBar tab={tab} onChange={setTab} />

      {deleted ? (
        <View
          style={{
            position: 'absolute',
            left: 20,
            right: 20,
            bottom: insets.bottom + 142,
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

function TabBar({ tab, onChange }: { tab: TabKey; onChange: (t: TabKey) => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flexDirection: 'row',
        paddingTop: 8,
        paddingBottom: Math.max(insets.bottom, 8),
        backgroundColor: t.card,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: t.line,
      }}
    >
      {TABS.map((item) => {
        const active = item.key === tab;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            style={{ flex: 1, alignItems: 'center', gap: 3 }}
          >
            <Ionicons name={active ? item.active : item.icon} size={22} color={active ? t.primary : t.sub} />
            <Text style={{ fontSize: 10, color: active ? t.primary : t.sub, fontWeight: active ? '600' : '400' }}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
