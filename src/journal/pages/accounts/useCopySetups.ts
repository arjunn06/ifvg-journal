// The copy setups for the Accounts screen: load, save and remove, with the storage they ended up in.

import { useCallback, useEffect, useState } from 'react';
import { useJournal } from '../../JournalProvider';
import { listSetups, persist, type CopySetup, type CopyStorage } from './copy';

export function useCopySetups() {
  const { isDemo, userId } = useJournal();
  const [setups, setSetups] = useState<CopySetup[]>([]);
  const [storage, setStorage] = useState<CopyStorage>(isDemo ? 'sample' : 'cloud');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { const r = await listSetups({ isDemo, userId }); setSetups(r.setups); setStorage(r.storage); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load copy setups.'); }
    finally { setLoading(false); }
  }, [isDemo, userId]);
  useEffect(() => { load(); }, [load]);

  const save = useCallback(async (s: CopySetup) => {
    const next = setups.some((x) => x.id === s.id) ? setups.map((x) => (x.id === s.id ? s : x)) : [...setups, s];
    setStorage(await persist({ isDemo, userId }, next, s, null, storage));
    setSetups(next);
  }, [setups, isDemo, userId, storage]);

  const remove = useCallback(async (id: string) => {
    const next = setups.filter((x) => x.id !== id);
    setStorage(await persist({ isDemo, userId }, next, null, id, storage));
    setSetups(next);
  }, [setups, isDemo, userId, storage]);

  return { setups, storage, loading, error, save, remove };
}
