import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Account, AppData, Category, ImportBatch, Settings, Txn } from './types';
import { newId, childIcon, seedChildrenFor, seedData } from './seed';
import { ymd } from './utils';

const KEY = 'jz:data:v1';
const SNAP = 'jz:snap:';
const MAX_SNAPS = 7;

/** v1 → v2：给默认父分类补上二级分类（只补一次） */
function upgradeCategories(data: AppData) {
  const parents = data.categories.filter((c) => !c.parentId && !c.archived);
  for (const p of parents) {
    if (data.categories.some((c) => c.parentId === p.id)) continue;
    const names = seedChildrenFor(p.type, p.name);
    if (!names.length) continue;
    names.forEach((name, i) => {
      data.categories.push({
        id: newId('cat'),
        name,
        type: p.type,
        icon: childIcon(name, p.icon),
        color: p.color,
        sort: i,
        parentId: p.id,
      });
    });
  }
}

/** v2 → v3：给默认子分类换上各自的图标 */
function refreshChildIcons(data: AppData) {
  data.categories = data.categories.map((c) => {
    if (!c.parentId) return c;
    const parent = data.categories.find((p) => p.id === c.parentId);
    const icon = childIcon(c.name, c.icon);
    return icon === c.icon ? c : { ...c, icon, color: c.color ?? parent?.color };
  });
}

function migrate(raw: any): AppData {
  const base = seedData();
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.txns)) return base;
  const data: AppData = {
    version: 4,
    settings: { ...base.settings, ...(raw.settings ?? {}) },
    categories:
      Array.isArray(raw.categories) && raw.categories.length ? raw.categories : base.categories,
    accounts: Array.isArray(raw.accounts) && raw.accounts.length ? raw.accounts : base.accounts,
    txns: raw.txns.filter((t: any) => t && typeof t.amount === 'number'),
    imports: Array.isArray(raw.imports)
      ? raw.imports.filter((b: any) => b && typeof b.id === 'string' && Array.isArray(b.txnIds))
      : [],
  };
  const from = raw.version ?? 1;
  if (from < 2) upgradeCategories(data);
  if (from < 3) refreshChildIcons(data);
  return data;
}

type StoreValue = {
  data: AppData;
  ready: boolean;
  addTxn: (input: Omit<Txn, 'id' | 'createdAt' | 'updatedAt'>) => Txn;
  updateTxn: (id: string, patch: Partial<Txn>) => void;
  deleteTxn: (id: string) => Txn | undefined;
  restoreTxn: (t: Txn) => void;
  addCategory: (input: Omit<Category, 'id' | 'sort'>) => void;
  updateCategory: (id: string, patch: Partial<Category>) => void;
  removeCategory: (id: string) => 'deleted' | 'archived';
  moveCategory: (id: string, dir: -1 | 1) => void;
  addAccount: (input: Omit<Account, 'id' | 'sort'>) => void;
  updateAccount: (id: string, patch: Partial<Account>) => void;
  removeAccount: (id: string) => 'deleted' | 'hidden';
  setSettings: (patch: Partial<Settings>) => void;
  replaceData: (d: AppData) => void;
  importTxns: (input: {
    txns: Omit<Txn, 'id' | 'createdAt' | 'updatedAt' | 'importId'>[];
    source: string;
    fileName?: string;
    skipped: number;
  }) => { id: string; count: number };
  undoImport: (id: string) => number;
  listSnapshots: () => Promise<{ key: string; day: string }[]>;
  restoreSnapshot: (key: string) => Promise<void>;
  backupNow: () => Promise<void>;
};

const Ctx = createContext<StoreValue | null>(null);

export function useStore(): StoreValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside StoreProvider');
  return v;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(() => seedData());
  const [ready, setReady] = useState(false);
  const ref = useRef<AppData>(data);
  ref.current = data;

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw && alive) setData(migrate(JSON.parse(raw)));
      } catch (e) {
        console.warn('load failed', e);
      }
      if (alive) setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const writeSnap = useCallback(async (d: AppData) => {
    const key = `${SNAP}${ymd(new Date())}`;
    const exists = await AsyncStorage.getItem(key);
    if (exists) return;
    await AsyncStorage.setItem(key, JSON.stringify(d));
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(SNAP)).sort();
    const dead = keys.slice(0, Math.max(0, keys.length - MAX_SNAPS));
    if (dead.length) await AsyncStorage.multiRemove(dead);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      AsyncStorage.setItem(KEY, JSON.stringify(data)).catch((e) => console.warn('save failed', e));
      writeSnap(data).catch((e) => console.warn('snapshot failed', e));
    }, 250);
    return () => clearTimeout(timer);
  }, [data, ready, writeSnap]);

  const addTxn = useCallback((input: Omit<Txn, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = new Date().toISOString();
    const txn: Txn = { ...input, id: newId('txn'), createdAt: now, updatedAt: now };
    setData((d) => ({
      ...d,
      txns: [txn, ...d.txns],
      settings: {
        ...d.settings,
        lastCategoryId: txn.categoryId ?? d.settings.lastCategoryId,
        lastAccountId: txn.accountId,
      },
    }));
    return txn;
  }, []);

  const updateTxn = useCallback((id: string, patch: Partial<Txn>) => {
    setData((d) => ({
      ...d,
      txns: d.txns.map((t) =>
        t.id === id ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t,
      ),
    }));
  }, []);

  const deleteTxn = useCallback((id: string) => {
    const found = ref.current.txns.find((t) => t.id === id);
    setData((d) => ({ ...d, txns: d.txns.filter((t) => t.id !== id) }));
    return found;
  }, []);

  const restoreTxn = useCallback((t: Txn) => {
    setData((d) => (d.txns.some((x) => x.id === t.id) ? d : { ...d, txns: [t, ...d.txns] }));
  }, []);

  const addCategory = useCallback((input: Omit<Category, 'id' | 'sort'>) => {
    setData((d) => {
      const siblings = d.categories.filter(
        (c) => c.type === input.type && (c.parentId ?? '') === (input.parentId ?? ''),
      );
      return {
        ...d,
        categories: [...d.categories, { ...input, id: newId('cat'), sort: siblings.length }],
      };
    });
  }, []);

  const updateCategory = useCallback((id: string, patch: Partial<Category>) => {
    setData((d) => ({
      ...d,
      categories: d.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  }, []);

  const removeCategory = useCallback((id: string): 'deleted' | 'archived' => {
    const ids = [id, ...ref.current.categories.filter((c) => c.parentId === id).map((c) => c.id)];
    const used = ref.current.txns.some((t) => t.categoryId && ids.includes(t.categoryId));
    if (used) {
      setData((d) => ({
        ...d,
        categories: d.categories.map((c) => (ids.includes(c.id) ? { ...c, archived: true } : c)),
      }));
      return 'archived';
    }
    setData((d) => ({ ...d, categories: d.categories.filter((c) => !ids.includes(c.id)) }));
    return 'deleted';
  }, []);

  const moveCategory = useCallback((id: string, dir: -1 | 1) => {
    setData((d) => {
      const cat = d.categories.find((c) => c.id === id);
      if (!cat) return d;
      const same = d.categories
        .filter((c) => c.type === cat.type && (c.parentId ?? '') === (cat.parentId ?? ''))
        .sort((a, b) => a.sort - b.sort);
      const idx = same.findIndex((c) => c.id === id);
      const swap = same[idx + dir];
      if (!swap) return d;
      return {
        ...d,
        categories: d.categories.map((c) => {
          if (c.id === cat.id) return { ...c, sort: swap.sort };
          if (c.id === swap.id) return { ...c, sort: cat.sort };
          return c;
        }),
      };
    });
  }, []);

  const addAccount = useCallback((input: Omit<Account, 'id' | 'sort'>) => {
    setData((d) => ({
      ...d,
      accounts: [...d.accounts, { ...input, id: newId('acc'), sort: d.accounts.length }],
    }));
  }, []);

  const updateAccount = useCallback((id: string, patch: Partial<Account>) => {
    setData((d) => ({
      ...d,
      accounts: d.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
  }, []);

  const removeAccount = useCallback((id: string): 'deleted' | 'hidden' => {
    const used = ref.current.txns.some((t) => t.accountId === id || t.toAccountId === id);
    if (used) {
      setData((d) => ({
        ...d,
        accounts: d.accounts.map((a) => (a.id === id ? { ...a, hidden: true } : a)),
      }));
      return 'hidden';
    }
    setData((d) => ({ ...d, accounts: d.accounts.filter((a) => a.id !== id) }));
    return 'deleted';
  }, []);

  const setSettings = useCallback((patch: Partial<Settings>) => {
    setData((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
  }, []);

  const replaceData = useCallback((d: AppData) => setData(migrate(d)), []);

  /** 批量写入导入的账单，并记一条可撤销的导入批次 */
  const importTxns = useCallback(
    (input: {
      txns: Omit<Txn, 'id' | 'createdAt' | 'updatedAt' | 'importId'>[];
      source: string;
      fileName?: string;
      skipped: number;
    }) => {
      const now = new Date().toISOString();
      const importId = newId('imp');
      const created: Txn[] = input.txns.map((t) => ({
        ...t,
        id: newId('txn'),
        createdAt: now,
        updatedAt: now,
        importId,
      }));
      const batch: ImportBatch = {
        id: importId,
        at: now,
        source: input.source,
        fileName: input.fileName,
        count: created.length,
        skipped: input.skipped,
        txnIds: created.map((t) => t.id),
      };
      setData((d) => ({
        ...d,
        txns: [...created, ...d.txns],
        imports: [batch, ...d.imports].slice(0, 50),
      }));
      return { id: importId, count: created.length };
    },
    [],
  );

  /** 撤销一次导入，整批删除对应的账单 */
  const undoImport = useCallback((id: string) => {
    const removed = ref.current.txns.filter((t) => t.importId === id).length;
    setData((d) => ({
      ...d,
      txns: d.txns.filter((t) => t.importId !== id),
      imports: d.imports.filter((b) => b.id !== id),
    }));
    return removed;
  }, []);

  const listSnapshots = useCallback(async () => {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(SNAP));
    return keys.map((k) => ({ key: k, day: k.slice(SNAP.length) })).sort((a, b) => (a.day < b.day ? 1 : -1));
  }, []);

  const restoreSnapshot = useCallback(async (key: string) => {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) throw new Error('快照不存在');
    setData(migrate(JSON.parse(raw)));
  }, []);

  const backupNow = useCallback(async () => {
    await AsyncStorage.removeItem(`${SNAP}${ymd(new Date())}`);
    await writeSnap(ref.current);
  }, [writeSnap]);

  const value = useMemo<StoreValue>(
    () => ({
      data,
      ready,
      addTxn,
      updateTxn,
      deleteTxn,
      restoreTxn,
      addCategory,
      updateCategory,
      removeCategory,
      moveCategory,
      addAccount,
      updateAccount,
      removeAccount,
      setSettings,
      replaceData,
      importTxns,
      undoImport,
      listSnapshots,
      restoreSnapshot,
      backupNow,
    }),
    [
      data,
      ready,
      addTxn,
      updateTxn,
      deleteTxn,
      restoreTxn,
      addCategory,
      updateCategory,
      removeCategory,
      moveCategory,
      addAccount,
      updateAccount,
      removeAccount,
      setSettings,
      replaceData,
      importTxns,
      undoImport,
      listSnapshots,
      restoreSnapshot,
      backupNow,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
