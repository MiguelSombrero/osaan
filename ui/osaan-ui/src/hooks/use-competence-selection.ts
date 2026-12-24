'use client';

import { useState, useCallback } from 'react';
import type { Rating } from '@/types/rating';

/** A skill chosen on the page. It keeps its name, so the save dialog needs no catalogue lookup. */
interface SelectedSkill {
  name: string;
  rating: Rating | null;
}

interface CompetenceSelection {
  selected: Map<string, SelectedSkill>;
  toggle: (skill: { id: string; name: string }) => void;
  /** Chooses the skill, or leaves it as it is when already chosen */
  select: (skill: { id: string; name: string }) => void;
  deselect: (skillIds: string[]) => void;
  setRating: (skillId: string, rating: Rating) => void;
  clear: () => void;
  selectedCount: number;
  unratedCount: number;
  readyToSave: boolean;
}

function useCompetenceSelection(): CompetenceSelection {
  const [selected, setSelected] = useState<Map<string, SelectedSkill>>(new Map());

  const toggle = useCallback(({ id, name }: { id: string; name: string }) => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.set(id, { name, rating: null });
      }
      return next;
    });
  }, []);

  const select = useCallback(({ id, name }: { id: string; name: string }) => {
    setSelected((prev) => (prev.has(id) ? prev : new Map(prev).set(id, { name, rating: null })));
  }, []);

  const deselect = useCallback((skillIds: string[]) => {
    setSelected((prev) => new Map(Array.from(prev).filter(([id]) => !skillIds.includes(id))));
  }, []);

  const setRating = useCallback((skillId: string, rating: Rating) => {
    setSelected((prev) => {
      const skill = prev.get(skillId);
      if (!skill) return prev;
      const next = new Map(prev);
      next.set(skillId, { ...skill, rating });
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setSelected(new Map());
  }, []);

  const selectedCount = selected.size;
  const unratedCount = Array.from(selected.values()).filter((skill) => skill.rating === null).length;
  const readyToSave = selectedCount > 0 && unratedCount === 0;

  return { selected, toggle, select, deselect, setRating, clear, selectedCount, unratedCount, readyToSave };
}

export { useCompetenceSelection };
export type { SelectedSkill };
