import AsyncStorage from '@react-native-async-storage/async-storage';
import { File } from 'expo-file-system';
import { supabase } from '../lib/supabase';

export const HF_TOKEN_STORAGE_KEY = '@fitcheck_hf_token';

const VTON_SPACES = [
  'https://yisol-idm-vton.hf.space',
  'https://nymbo-virtual-try-on.hf.space',
];

export interface HfQuotaStatus {
  hasToken: boolean;
  username?: string;
  planLabel: string;
  quotaEstimate: string;
  spaceStage: string;
  tokenError?: string;
}

export async function getEffectiveHfToken(): Promise<string | undefined> {
  try {
    const saved = await AsyncStorage.getItem(HF_TOKEN_STORAGE_KEY);
    if (saved && saved.trim()) {
      return saved.trim();
    }
  } catch {}
  return process.env.EXPO_PUBLIC_HF_TOKEN || undefined;
}

export async function saveCustomHfToken(token: string): Promise<void> {
  const trimmed = token.trim();
  if (!trimmed) {
    await AsyncStorage.removeItem(HF_TOKEN_STORAGE_KEY);
  } else {
    await AsyncStorage.setItem(HF_TOKEN_STORAGE_KEY, trimmed);
  }
}

export async function checkHuggingFaceStatus(
  overrideToken?: string
): Promise<HfQuotaStatus> {
  const token =
    overrideToken !== undefined
      ? overrideToken.trim() || undefined
      : await getEffectiveHfToken();

  let spaceStage = 'UNKNOWN';
  try {
    const spaceRes = await fetch('https://huggingface.co/api/spaces/yisol/IDM-VTON');
    if (spaceRes.ok) {
      const spaceJson = await spaceRes.json();
      spaceStage = spaceJson?.runtime?.stage || 'RUNNING';
    }
  } catch {
    spaceStage = 'OFFLINE / UNREACHABLE';
  }

  if (!token) {
    return {
      hasToken: false,
      planLabel: 'Mode Anonim (Tanpa Token HF)',
      quotaEstimate: '~60 detik GPU/hari (2–3x generate per IP publik)',
      spaceStage,
    };
  }

  try {
    const whoRes = await fetch('https://huggingface.co/api/whoami-v2', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!whoRes.ok) {
      return {
        hasToken: false,
        planLabel: 'Token Tidak Valid',
        quotaEstimate: 'Periksa kembali token hf_... Anda',
        spaceStage,
        tokenError: `Token ditolak oleh Hugging Face (${whoRes.status})`,
      };
    }
    const whoJson = await whoRes.json();
    const username = whoJson?.name || 'User';
    const isPro = Boolean(whoJson?.isPro);

    return {
      hasToken: true,
      username,
      planLabel: isPro ? `Hugging Face PRO (@${username})` : `Hugging Face FREE (@${username})`,
      quotaEstimate: isPro
        ? '~25 menit ZeroGPU/hari + Prioritas Antrean Tinggi'
        : '~5 menit ZeroGPU/hari (~15–20x generate/hari)',
      spaceStage,
    };
  } catch {
    return {
      hasToken: true,
      planLabel: 'Token Tersimpan (Gagal Cek Jaringan)',
      quotaEstimate: '~5 menit ZeroGPU/hari',
      spaceStage,
    };
  }
}

interface GradioFileData {
  path: string;
  url?: string;
  orig_name?: string;
  meta: { _type: 'gradio.FileData' };
}

/**
 * Membaca URI gambar (baik `file://` lokal maupun `https://` remote) menjadi `Uint8Array`
 * menggunakan `expo-file-system` `File` yang kompatibel dengan WinterCG `expo/fetch` di Expo SDK 58.
 */
export async function readUriBytes(uri: string): Promise<Uint8Array> {
  if (uri.startsWith('http://') || uri.startsWith('https://')) {
    const res = await fetch(uri);
    if (!res.ok) {
      throw new Error(`Gagal mengunduh gambar (${res.status})`);
    }
    const buffer = await res.arrayBuffer();
    return new Uint8Array(buffer);
  }

  try {
    const localFile = new File(uri);
    return await localFile.bytes();
  } catch {
    const res = await fetch(uri);
    const buffer = await res.arrayBuffer();
    return new Uint8Array(buffer);
  }
}

/**
 * Unggah foto (baik URI lokal `file://` maupun URL `https://`) ke Supabase Storage
 * menggunakan `Uint8Array` secara langsung tanpa `FormData` legacy.
 */
export async function uploadPhotoToSupabase(
  uri: string,
  storagePath: string
): Promise<boolean> {
  try {
    const bytes = await readUriBytes(uri);
    const { error } = await supabase.storage
      .from('tryon-photos')
      .upload(storagePath, bytes, {
        contentType: 'image/jpeg',
        upsert: true,
      });
    return !error;
  } catch {
    return false;
  }
}

async function uploadToGradioSpace(
  baseUrl: string,
  apiPrefix: string,
  uri: string,
  hfToken?: string
): Promise<GradioFileData> {
  const fileBytes = await readUriBytes(uri);
  const fileName = `upload-${Date.now()}-${Math.floor(Math.random() * 1000)}.jpg`;

  const formData = new FormData();
  // Kompatibel penuh dengan `convertFormDataAsync` milik `expo/fetch` (Expo SDK 58)
  const expoCompatiblePart = {
    name: fileName,
    type: 'image/jpeg',
    bytes: async () => fileBytes,
  };
  formData.append('files', expoCompatiblePart as unknown as Blob);

  const headers: Record<string, string> = {};
  if (hfToken) {
    headers.Authorization = `Bearer ${hfToken}`;
  }

  const uploadRes = await fetch(`${baseUrl}${apiPrefix}/upload`, {
    method: 'POST',
    headers,
    body: formData,
  });

  if (!uploadRes.ok) {
    throw new Error(`Gagal mengunggah gambar ke server AI (${uploadRes.status})`);
  }

  const paths = (await uploadRes.json()) as string[];
  const uploadedPath = paths?.[0];
  if (!uploadedPath) {
    throw new Error('Path gambar dari server AI kosong');
  }

  return {
    path: uploadedPath,
    url: `${baseUrl}${apiPrefix}/file=${uploadedPath}`,
    orig_name: fileName,
    meta: { _type: 'gradio.FileData' },
  };
}

async function callIdmVtonWithPrefix(
  baseUrl: string,
  apiPrefix: '/gradio_api' | '',
  personUri: string,
  garmentUri: string,
  prompt: string,
  hfToken?: string
): Promise<string> {
  const [personFile, garmentFile] = await Promise.all([
    uploadToGradioSpace(baseUrl, apiPrefix, personUri, hfToken),
    uploadToGradioSpace(baseUrl, apiPrefix, garmentUri, hfToken),
  ]);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (hfToken) {
    headers.Authorization = `Bearer ${hfToken}`;
  }

  const callRes = await fetch(`${baseUrl}${apiPrefix}/call/tryon`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      data: [
        {
          background: personFile,
          layers: [],
          composite: null,
        },
        garmentFile,
        prompt || 'Short sleeve top',
        true,
        true,
        30,
        42,
      ],
    }),
  });

  if (!callRes.ok) {
    const errText = await callRes.text().catch(() => '');
    throw new Error(
      `Endpoint AI tidak merespons (${callRes.status})${errText ? `: ${errText.slice(0, 120)}` : ''}`
    );
  }

  const callJson = (await callRes.json()) as { event_id?: string };
  if (!callJson.event_id) {
    throw new Error('Tidak mendapatkan event_id dari server AI');
  }

  const streamHeaders: Record<string, string> = {};
  if (hfToken) {
    streamHeaders.Authorization = `Bearer ${hfToken}`;
  }

  const sseRes = await fetch(
    `${baseUrl}${apiPrefix}/call/tryon/${callJson.event_id}`,
    { headers: streamHeaders }
  );

  if (!sseRes.ok) {
    throw new Error(`Gagal membaca hasil AI (${sseRes.status})`);
  }

  const sseText = await sseRes.text();
  const lines = sseText.split('\n');
  let lastEvent = '';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('event:')) {
      lastEvent = line.replace('event:', '').trim();
    } else if (line.startsWith('data:')) {
      const payload = line.replace('data:', '').trim();
      if (lastEvent === 'error') {
        let parsedErr = payload;
        try {
          const obj = JSON.parse(payload);
          parsedErr = obj?.message || obj?.title || payload;
        } catch {}
        throw new Error(
          parsedErr && parsedErr !== 'null'
            ? String(parsedErr)
            : 'Kuota GPU gratis Hugging Face sedang penuh.'
        );
      }
      if (lastEvent === 'complete') {
        const parsed = JSON.parse(payload);
        const firstOutput = Array.isArray(parsed) ? parsed[0] : parsed?.data?.[0];
        if (typeof firstOutput === 'string') {
          return firstOutput;
        }
        if (firstOutput?.url) {
          return firstOutput.url as string;
        }
        if (firstOutput?.path) {
          return `${baseUrl}${apiPrefix}/file=${firstOutput.path}`;
        }
      }
    }
  }

  throw new Error('Server AI tidak mengembalikan gambar hasil try-on.');
}

/**
 * Menjalankan AI Virtual Try-On secara langsung ke IDM-VTON (dan fallback ke mirror / Supabase Edge Function).
 */
export async function generateVirtualTryOn(params: {
  personUri: string;
  garmentUri: string;
  prompt: string;
  jobId?: string;
  personStoragePath?: string;
  garmentStoragePath?: string;
}): Promise<{ resultUrl?: string; errorMessage?: string }> {
  const hfToken = await getEffectiveHfToken();
  let lastError = '';

  // 1. Coba panggil Gradio API langsung pada daftar Space VTON
  for (const spaceUrl of VTON_SPACES) {
    for (const prefix of ['/gradio_api', ''] as const) {
      try {
        const url = await callIdmVtonWithPrefix(
          spaceUrl,
          prefix,
          params.personUri,
          params.garmentUri,
          params.prompt,
          hfToken
        );
        if (url) {
          return { resultUrl: url };
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Gagal memproses AI Try-On';
        if (
          lastError.toLowerCase().includes('quota') ||
          lastError.toLowerCase().includes('zerogpu') ||
          lastError.toLowerCase().includes('queue')
        ) {
          break;
        }
      }
    }
  }

  // 2. Fallback ke Supabase Edge Function `process-tryon` apabila tersedia jobId
  if (params.jobId && params.personStoragePath && params.garmentStoragePath) {
    try {
      const { data: fnData, error: fnErr } = await supabase.functions.invoke(
        'process-tryon',
        {
          body: {
            job_id: params.jobId,
            person_image_path: params.personStoragePath,
            garment_image_path: params.garmentStoragePath,
            prompt: params.prompt,
          },
        }
      );

      if (fnData?.result_url) {
        return { resultUrl: fnData.result_url as string };
      }
      if (fnErr) {
        lastError = lastError || fnErr.message;
      }
    } catch (err) {
      if (!lastError && err instanceof Error) {
        lastError = err.message;
      }
    }
  }

  return {
    errorMessage:
      lastError ||
      'Server AI Virtual Try-On sedang sibuk. Menampilkan simulasi proporsi kaos pada tubuh.',
  };
}
