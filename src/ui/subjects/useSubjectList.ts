import { useEffect, useState } from 'react';
import type { Subject } from '../../domain/index.ts';
import { useAppServices } from '../appServices.ts';

export function useSubjectList(): { subjects: Subject[]; loaded: boolean } {
  const { subjects: subjectService } = useAppServices();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let requestSeq = 0;

    function load() {
      const seq = ++requestSeq;
      void subjectService.list({ includeArchived: true }).then((list) => {
        if (!cancelled && seq === requestSeq) {
          setSubjects(list);
          setLoaded(true);
        }
      });
    }

    load();
    const unsubscribe = subjectService.subscribe(load);

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [subjectService]);

  return { subjects, loaded };
}
