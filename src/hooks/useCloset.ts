import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  getLocalClosetGarments,
  getLocalClosetResults,
  removeLocalClosetGarment,
  removeLocalClosetResult,
} from '../lib/localAccountStore';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { GarmentCategory, StretchType } from '../utils/estimator';

export interface ClosetGarment {
  id: string;
  uri: string;
  image_path: string;
  label?: string | null;
  category?: GarmentCategory;
  chest_width_cm: number;
  hem_width_cm: number | null;
  shoulder_width_cm: number | null;
  length_cm: number | null;
  stretch_type: StretchType;
}

export interface ClosetResult {
  id: string;
  uri: string;
  image_path?: string;
}

const BUCKET = 'tryon-photos';

/** Saved garments and finished try-on results (hybrid: local persistent + Supabase cloud). */
export function useCloset() {
  const { session, user, isDemo } = useAuth();
  const enabled = Boolean(user && !isDemo);
  const canQueryCloud = Boolean(session && user && !isDemo && isSupabaseConfigured);

  const [garments, setGarments] = useState<ClosetGarment[]>([]);
  const [results, setResults] = useState<ClosetResult[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!enabled || !user) return;
    setLoading(true);
    try {
      const [localGarments, localResults] = await Promise.all([
        getLocalClosetGarments(user.id),
        getLocalClosetResults(user.id),
      ]);

      const localMetaByPath = new Map<
        string,
        { label?: string | null; category?: GarmentCategory }
      >();
      for (const lg of localGarments) {
        if (lg.image_path && (lg.label || lg.category)) {
          localMetaByPath.set(lg.image_path, {
            label: lg.label,
            category: lg.category,
          });
        }
      }

      let cloudGarments: ClosetGarment[] = [];
      let cloudResults: ClosetResult[] = [];

      if (canQueryCloud) {
        try {
          const [g, r] = await Promise.all([
            supabase
              .from('garments')
              .select(
                'id, image_path, chest_width_cm, hem_width_cm, shoulder_width_cm, length_cm, stretch_type'
              )
              .eq('user_id', user.id)
              .not('image_path', 'is', null)
              .order('created_at', { ascending: false })
              .limit(40),
            supabase
              .from('tryon_jobs')
              .select('id, result_image_path')
              .eq('user_id', user.id)
              .eq('status', 'done')
              .not('result_image_path', 'is', null)
              .order('created_at', { ascending: false })
              .limit(40),
          ]);

          const garmentRows = g.data ?? [];
          const resultRows = r.data ?? [];
          const paths = [
            ...garmentRows.map((row) => row.image_path as string),
            ...resultRows.map((row) => row.result_image_path as string),
          ];

          const urls = new Map<string, string>();
          if (paths.length > 0) {
            const { data } = await supabase.storage
              .from(BUCKET)
              .createSignedUrls(paths, 3600);
            data?.forEach((d) => {
              if (d.path && d.signedUrl) urls.set(d.path, d.signedUrl);
            });
          }

          cloudGarments = garmentRows.flatMap((row) => {
            const uri = urls.get(row.image_path);
            if (!uri) return [];
            const meta = localMetaByPath.get(row.image_path);
            return [
              {
                ...row,
                uri,
                label: meta?.label ?? null,
                category: meta?.category ?? 'tshirt',
              } as ClosetGarment,
            ];
          });
          cloudResults = resultRows.flatMap((row) => {
            const uri = urls.get(row.result_image_path);
            return uri
              ? [{ id: row.id as string, uri, image_path: row.result_image_path as string }]
              : [];
          });
        } catch {
          // Server Supabase offline/paused: gunakan data lokal akun
        }
      }

      const seenPaths = new Set(cloudGarments.map((cg) => cg.image_path));
      const mergedGarments: ClosetGarment[] = [
        ...cloudGarments,
        ...localGarments.filter((lg) => !lg.image_path || !seenPaths.has(lg.image_path)),
      ];

      const seenResultUris = new Set(cloudResults.map((cr) => cr.uri));
      const mergedResults: ClosetResult[] =
        cloudResults.length > 0
          ? [
              ...cloudResults,
              ...localResults.filter((lr) => !seenResultUris.has(lr.uri)),
            ]
          : localResults;

      setGarments(mergedGarments);
      setResults(mergedResults);
    } finally {
      setLoading(false);
    }
  }, [enabled, canQueryCloud, user]);

  const deleteGarment = useCallback(
    async (garment: ClosetGarment) => {
      if (!user) return;
      setGarments((prev) => prev.filter((g) => g.id !== garment.id));

      const localItems = await getLocalClosetGarments(user.id);
      const matchingLocal = localItems.find(
        (lg) => lg.id === garment.id || (garment.image_path && lg.image_path === garment.image_path)
      );
      if (matchingLocal) {
        await removeLocalClosetGarment(user.id, matchingLocal.id);
      }

      if (canQueryCloud && !garment.id.startsWith('local-')) {
        try {
          await supabase
            .from('garments')
            .delete()
            .eq('id', garment.id)
            .eq('user_id', user.id);
          if (garment.image_path) {
            await supabase.storage.from(BUCKET).remove([garment.image_path]);
          }
        } catch {}
      }
    },
    [user, canQueryCloud]
  );

  const deleteResult = useCallback(
    async (result: ClosetResult) => {
      if (!user) return;
      setResults((prev) => prev.filter((r) => r.id !== result.id));

      await removeLocalClosetResult(user.id, result.id);

      if (canQueryCloud && !result.id.startsWith('local-')) {
        try {
          await supabase
            .from('tryon_jobs')
            .delete()
            .eq('id', result.id)
            .eq('user_id', user.id);
          if (result.image_path) {
            await supabase.storage.from(BUCKET).remove([result.image_path]);
          }
        } catch {}
      }
    },
    [user, canQueryCloud]
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  return {
    enabled,
    garments,
    results,
    loading,
    refresh,
    deleteGarment,
    deleteResult,
  };
}
