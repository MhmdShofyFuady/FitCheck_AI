import AsyncStorage from '@react-native-async-storage/async-storage';
import { User } from '@supabase/supabase-js';
import { Directory, File, Paths } from 'expo-file-system';
import { StretchType } from '../utils/estimator';

const ACCOUNTS_KEY = '@fitcheck_registered_accounts_v1';
const ACTIVE_LOCAL_USER_KEY = '@fitcheck_active_local_user_v1';

export interface StoredLocalAccount {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  createdAt: string;
}

export interface LocalProfileData {
  height_cm: number | null;
  chest_cm: number | null;
  weight_kg: number | null;
  waist_cm: number | null;
  shoulder_cm: number | null;
  updated_at?: string;
}

export interface LocalClosetGarment {
  id: string;
  uri: string;
  image_path: string;
  chest_width_cm: number;
  hem_width_cm: number | null;
  shoulder_width_cm: number | null;
  length_cm: number | null;
  stretch_type: StretchType;
  created_at: string;
}

export interface LocalClosetResult {
  id: string;
  uri: string;
  created_at: string;
}

/**
 * Hash sederhana deterministik untuk menyimpan password akun lokal secara non-plaintext.
 */
function hashPassword(email: string, password: string): string {
  const input = `${email.toLowerCase().trim()}::fitcheck::${password}`;
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

function generateLocalUuid(): string {
  const s4 = () =>
    Math.floor((1 + Math.random()) * 0x10000)
      .toString(16)
      .substring(1);
  return `${s4()}${s4()}-${s4()}-4${s4().slice(1)}-a${s4().slice(1)}-${s4()}${s4()}${s4()}`;
}

export function isNetworkOrDnsError(errOrMessage: unknown): boolean {
  const msg =
    typeof errOrMessage === 'string'
      ? errOrMessage
      : errOrMessage instanceof Error
        ? errOrMessage.message
        : String(errOrMessage ?? '');
  const lower = msg.toLowerCase();
  return (
    lower.includes('fetch failed') ||
    lower.includes('hostname could not be found') ||
    lower.includes('network request failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('could not connect') ||
    lower.includes('internet connection appears to be offline') ||
    lower.includes('timed out') ||
    lower.includes('enotfound')
  );
}

export function toSupabaseUserShape(account: StoredLocalAccount): User {
  return {
    id: account.id,
    email: account.email,
    app_metadata: { provider: 'local' },
    user_metadata: { full_name: account.fullName },
    aud: 'authenticated',
    created_at: account.createdAt,
  } as User;
}

async function readAccountsMap(): Promise<Record<string, StoredLocalAccount>> {
  try {
    const raw = await AsyncStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, StoredLocalAccount>;
  } catch {
    return {};
  }
}

async function writeAccountsMap(map: Record<string, StoredLocalAccount>): Promise<void> {
  await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(map));
}

export async function registerLocalAccount(params: {
  email: string;
  password: string;
  fullName: string;
}): Promise<StoredLocalAccount> {
  const email = params.email.trim().toLowerCase();
  const map = await readAccountsMap();

  if (map[email]) {
    throw new Error('Email ini sudah terdaftar. Silakan masuk menggunakan akun Anda.');
  }

  const account: StoredLocalAccount = {
    id: generateLocalUuid(),
    email,
    passwordHash: hashPassword(email, params.password),
    fullName: params.fullName.trim(),
    createdAt: new Date().toISOString(),
  };

  map[email] = account;
  await writeAccountsMap(map);
  await AsyncStorage.setItem(ACTIVE_LOCAL_USER_KEY, JSON.stringify(account));
  return account;
}

export async function mirrorCloudAccountLocally(params: {
  id: string;
  email: string;
  password: string;
  fullName?: string;
}): Promise<void> {
  try {
    const email = params.email.trim().toLowerCase();
    const map = await readAccountsMap();
    const existing = map[email];
    map[email] = {
      id: params.id,
      email,
      passwordHash: hashPassword(email, params.password),
      fullName: params.fullName?.trim() || existing?.fullName || email.split('@')[0] || 'Pengguna',
      createdAt: existing?.createdAt || new Date().toISOString(),
    };
    await writeAccountsMap(map);
  } catch {}
}

export async function signInLocalAccount(
  rawEmail: string,
  password: string
): Promise<StoredLocalAccount> {
  const email = rawEmail.trim().toLowerCase();
  const map = await readAccountsMap();
  const account = map[email];

  if (!account || account.passwordHash !== hashPassword(email, password)) {
    throw new Error(
      'Email atau password salah. Pastikan Anda sudah mendaftar dan memasukkan data dengan benar.'
    );
  }

  await AsyncStorage.setItem(ACTIVE_LOCAL_USER_KEY, JSON.stringify(account));
  return account;
}

export async function getActiveLocalAccount(): Promise<StoredLocalAccount | null> {
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_LOCAL_USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredLocalAccount;
  } catch {
    return null;
  }
}

export async function clearActiveLocalAccount(): Promise<void> {
  try {
    await AsyncStorage.removeItem(ACTIVE_LOCAL_USER_KEY);
  } catch {}
}

// --- Per-User Profile Persistence ---

function profileKey(userId: string) {
  return `@fitcheck_profile_${userId}`;
}

function garmentsKey(userId: string) {
  return `@fitcheck_garments_${userId}`;
}

function resultsKey(userId: string) {
  return `@fitcheck_results_${userId}`;
}

export async function saveUserProfileLocal(
  userId: string,
  data: LocalProfileData
): Promise<void> {
  await AsyncStorage.setItem(profileKey(userId), JSON.stringify(data));
}

export async function getUserProfileLocal(
  userId: string
): Promise<LocalProfileData | null> {
  try {
    const raw = await AsyncStorage.getItem(profileKey(userId));
    if (!raw) return null;
    return JSON.parse(raw) as LocalProfileData;
  } catch {
    return null;
  }
}

// --- Per-User Closet & Persistent File Storage ---

export function persistClosetImageUri(
  userId: string,
  sourceUri: string,
  prefix: 'garment' | 'result'
): string {
  if (!sourceUri || sourceUri.startsWith('http://') || sourceUri.startsWith('https://')) {
    return sourceUri;
  }
  try {
    const userDir = new Directory(Paths.document, 'fitcheck-closet', userId);
    userDir.create({ intermediates: true, idempotent: true });
    const fileName = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}.jpg`;
    const destFile = new File(userDir, fileName);
    if (sourceUri === destFile.uri) return sourceUri;
    const srcFile = new File(sourceUri);
    if (srcFile.exists) {
      srcFile.copy(destFile);
      return destFile.uri;
    }
    return sourceUri;
  } catch {
    return sourceUri;
  }
}

export async function getLocalClosetGarments(
  userId: string
): Promise<LocalClosetGarment[]> {
  try {
    const raw = await AsyncStorage.getItem(garmentsKey(userId));
    if (!raw) return [];
    const items = JSON.parse(raw) as LocalClosetGarment[];
    return items.filter((g) => Boolean(g.uri));
  } catch {
    return [];
  }
}

export async function addLocalClosetGarment(
  userId: string,
  item: Omit<LocalClosetGarment, 'id' | 'created_at' | 'uri'> & { uri: string }
): Promise<LocalClosetGarment> {
  const persistedUri = persistClosetImageUri(userId, item.uri, 'garment');
  const existing = await getLocalClosetGarments(userId);
  const created: LocalClosetGarment = {
    ...item,
    id: `local-g-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    uri: persistedUri,
    created_at: new Date().toISOString(),
  };
  const next = [created, ...existing].slice(0, 60);
  await AsyncStorage.setItem(garmentsKey(userId), JSON.stringify(next));
  return created;
}

export async function getLocalClosetResults(
  userId: string
): Promise<LocalClosetResult[]> {
  try {
    const raw = await AsyncStorage.getItem(resultsKey(userId));
    if (!raw) return [];
    const items = JSON.parse(raw) as LocalClosetResult[];
    return items.filter((r) => Boolean(r.uri));
  } catch {
    return [];
  }
}

export async function addLocalClosetResult(
  userId: string,
  resultUri: string
): Promise<LocalClosetResult> {
  const persistedUri = persistClosetImageUri(userId, resultUri, 'result');
  const existing = await getLocalClosetResults(userId);
  const created: LocalClosetResult = {
    id: `local-r-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    uri: persistedUri,
    created_at: new Date().toISOString(),
  };
  const next = [created, ...existing].slice(0, 60);
  await AsyncStorage.setItem(resultsKey(userId), JSON.stringify(next));
  return created;
}

export async function clearUserDataLocal(userId: string): Promise<void> {
  try {
    await AsyncStorage.multiRemove([
      profileKey(userId),
      garmentsKey(userId),
      resultsKey(userId),
    ]);
    const userDir = new Directory(Paths.document, 'fitcheck-closet', userId);
    if (userDir.exists) {
      userDir.delete();
    }
  } catch {}
}
