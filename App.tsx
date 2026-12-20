import { Ionicons } from '@expo/vector-icons';
import { BlurView, BlurTargetView } from 'expo-blur';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  LayoutAnimation,
  Platform,
  Pressable,
  Text,
  UIManager,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountDetailScreen } from './src/screens/AccountDetail';
import { EntrySheet } from './src/EntrySheet';
import { AssetsScreen } from './src/screens/Assets';
import { BackupScreen } from './src/screens/Backup';
import { ImportScreen } from './src/screens/Import';
import { LedgerScreen } from './src/screens/Ledger';
import { CategoriesScreen } from './src/screens/Manage';
import { PreferencesScreen } from './src/screens/Preferences';
import { SettingsScreen } from './src/screens/Settings';
import { StatsScreen } from './src/screens/Stats';
import { StoreProvider, useStore } from './src/store';
import { dark, light } from './src/theme';
import { Txn } from './src/types';
import { PageTransition, ThemeProvider, useTheme } from './src/ui';

type TabKey = 'ledger' | 'assets' | 'stats';
type SubKey = 'settings' | 'prefs' | 'categories' | 'import' | 'backup';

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
  // 子页面用栈保存：设置 → 分类管理，返回时回到上一级而不是直接回 Tab
  const [subs, setSubs] = useState<SubKey[]>([]);
  /** 资产里点开的账户详情；和子页面栈互斥，返回先回资产列表 */
  const [accountId, setAccountId] = useState<string | null>(null);
  /** 子页面切换方向：进入下一级从右滑入，返回上一级从左滑入 */
  const [navMode, setNavMode] = useState<'slide' | 'back'>('slide');
  const [entryOpen, setEntryOpen] = useState(false);
  const [entryTxn, setEntryTxn] = useState<Txn | null>(null);
  const [deleted, setDeleted] = useState<Txn | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const targetRef = useRef<React.ComponentRef<typeof View>>(null);

  useEffect(() => {
    // 老架构的 Android 需要手动打开 LayoutAnimation；新架构里是原生支持 / no-op
    const fabric = (globalThis as unknown as { nativeFabricUIManager?: unknown })
      .nativeFabricUIManager;
    if (Platform.OS === 'android' && !fabric && UIManager.setLayoutAnimationEnabledExperimental) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  // 系统返回键 / 全面屏左滑：先关弹层，再退账户详情 / 子页面，都没有才让系统退出 App
  useEffect(() => {
    const onBack = () => {
      if (entryOpen) {
        setEntryOpen(false);
        return true;
      }
      if (accountId) {
        setNavMode('back');
        setAccountId(null);
        return true;
      }
      if (subs.length > 0) {
        setNavMode('back');
        setSubs((s) => s.slice(0, -1));
        return true;
      }
      return false;
    };
    const handle = BackHandler.addEventListener('hardwareBackPress', onBack);
    return () => handle.remove();
  }, [entryOpen, accountId, subs.length]);

  const pushSub = (key: SubKey) => {
    setNavMode('slide');
    setSubs((s) => [...s, key]);
  };
  const popSub = () => {
    setNavMode('back');
    setSubs((s) => s.slice(0, -1));
  };

  const openEntry = (txn?: Txn) => {
    setEntryTxn(txn ?? null);
    setEntryOpen(true);
  };

  const changeTab = (next: TabKey) => {
    if (next === tab) return;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setTab(next);
  };

  const handleDeleted = (txn: Txn) => {
    setDeleted(txn);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setDeleted(null), 5000);
  };

  const sub = subs[subs.length - 1];
  const subKey = `sub:${subs.join('>')}`;
  let content: React.ReactNode;

  if (sub === 'categories') {
    content = (
      <PageTransition key={subKey} mode={navMode}>
        <CategoriesScreen onBack={popSub} />
      </PageTransition>
    );
  } else if (sub === 'import') {
    content = (
      <PageTransition key={subKey} mode={navMode}>
        <ImportScreen onBack={popSub} />
      </PageTransition>
    );
  } else if (sub === 'backup') {
    content = (
      <PageTransition key={subKey} mode={navMode}>
        <BackupScreen onBack={popSub} />
      </PageTransition>
    );
  } else if (sub === 'prefs') {
    content = (
      <PageTransition key={subKey} mode={navMode}>
        <PreferencesScreen onBack={popSub} onOpenCategories={() => pushSub('categories')} />
      </PageTransition>
    );
  } else if (sub === 'settings') {
    content = (
      <PageTransition key={subKey} mode={navMode}>
        <SettingsScreen
          onBack={popSub}
          onOpenPrefs={() => pushSub('prefs')}
          onOpenCategories={() => pushSub('categories')}
          onOpenImport={() => pushSub('import')}
          onOpenBackup={() => pushSub('backup')}
        />
      </PageTransition>
    );
  } else if (accountId) {
    content = (
      <PageTransition key={`account-${accountId}`} mode={navMode}>
        <AccountDetailScreen
          accountId={accountId}
          onBack={() => {
            setNavMode('back');
            setAccountId(null);
          }}
          onOpenEntry={openEntry}
        />
      </PageTransition>
    );
  } else {
    content = (
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        {/* 磨砂要模糊的内容：三个 Tab 的页面 */}
        <BlurTargetView ref={targetRef} style={{ flex: 1 }}>
          <PageTransition key={tab} mode="fade">
            {tab === 'ledger' ? (
              <LedgerScreen onOpenEntry={openEntry} onOpenSettings={() => pushSub('settings')} />
            ) : tab === 'assets' ? (
              <AssetsScreen
                onOpenSettings={() => pushSub('settings')}
                onOpenAccount={(id) => {
                  setNavMode('slide');
                  setAccountId(id);
                }}
              />
            ) : (
              <StatsScreen onOpenSettings={() => pushSub('settings')} />
            )}
          </PageTransition>
        </BlurTargetView>

        <TabBar
          tab={tab}
          onChange={changeTab}
          onAdd={() => openEntry()}
          targetRef={targetRef}
          isDark={t.isDark}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      {content}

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
 * 材质是 HyperOS 那种清透磨砂：expo-blur 的真实背景模糊 + 半透明底 + 边缘高光。
 */
function TabBar({
  tab,
  onChange,
  onAdd,
  targetRef,
  isDark,
}: {
  tab: TabKey;
  onChange: (t: TabKey) => void;
  onAdd: () => void;
  targetRef: React.RefObject<React.ComponentRef<typeof View> | null>;
  isDark: boolean;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const blur = {
    intensity: isDark ? 60 : 55,
    tint: (isDark ? 'dark' : 'light') as 'dark' | 'light',
    blurMethod: 'dimezisBlurViewSdk31Plus' as const,
    blurTarget: targetRef,
  };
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
      <BlurView
        {...blur}
        style={{
          flex: 1,
          height: 62,
          flexDirection: 'row',
          alignItems: 'center',
          padding: 6,
          borderRadius: 31,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: t.glassBorder,
          backgroundColor: t.glass,
          shadowColor: '#000',
          shadowOpacity: 0.12,
          shadowRadius: 20,
          shadowOffset: { width: 0, height: 8 },
          elevation: 10,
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
                backgroundColor: active ? `${t.primary}1F` : 'transparent',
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
      </BlurView>

      <Pressable
        onPress={onAdd}
        accessibilityRole="button"
        accessibilityLabel="记一笔"
        style={({ pressed }) => ({ width: 62, height: 62, opacity: pressed ? 0.75 : 1 })}
      >
        <BlurView
          {...blur}
          style={{
            flex: 1,
            borderRadius: 31,
            overflow: 'hidden',
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1,
            borderColor: t.glassBorder,
            backgroundColor: t.glass,
            shadowColor: '#000',
            shadowOpacity: 0.12,
            shadowRadius: 20,
            shadowOffset: { width: 0, height: 8 },
            elevation: 10,
          }}
        >
          <Ionicons name="add" size={30} color={t.text} />
        </BlurView>
      </Pressable>
    </View>
  );
}
