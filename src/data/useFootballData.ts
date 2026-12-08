import { useEffect, useState, useCallback, useRef } from 'react';
import type { ClubDetailPayload, CoreDataset } from '../types';

export function useCoreDataset() {
  const [data, setData] = useState<CoreDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}data/core.json`);
      if (!res.ok) {
        throw new Error(`Dataset HTTP ${res.status}: ${res.statusText}`);
      }
      const json: CoreDataset = await res.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load football dataset');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { data, loading, error, reload: load };
}

export function useClubDetailsCache() {
  const cacheRef = useRef<Map<string, ClubDetailPayload>>(new Map());
  const [loadingIds, setLoadingIds] = useState<Set<string>>(new Set());
  const [clubDetails, setClubDetails] = useState<Record<string, ClubDetailPayload>>({});

  const fetchClubDetail = useCallback(async (clubId: string | null | undefined) => {
    if (!clubId) return null;
    if (cacheRef.current.has(clubId)) {
      return cacheRef.current.get(clubId)!;
    }

    setLoadingIds((prev) => new Set(prev).add(clubId));
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}data/clubs/${clubId}.json`);
      if (!res.ok) return null;
      const payload: ClubDetailPayload = await res.json();
      cacheRef.current.set(clubId, payload);
      setClubDetails((prev) => ({ ...prev, [clubId]: payload }));
      return payload;
    } catch {
      return null;
    } finally {
      setLoadingIds((prev) => {
        const next = new Set(prev);
        next.delete(clubId);
        return next;
      });
    }
  }, []);

  return { clubDetails, loadingIds, fetchClubDetail };
}
