'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { useGetSkills } from '@/api/generated/skills/skills';
import { isSkill } from '@/types/api';
import { useDebounce } from '@/hooks/use-debounce';
import { cn } from '@/lib/cn';

interface SkillComboboxProps {
  /** The text in the input */
  value: string;
  /** The text changed by typing: no catalog skill is chosen any more */
  onChange: (value: string) => void;
  /** A catalog skill was chosen from the list */
  onSelect: (skill: { id: string; name: string }) => void;
  /** Also the name of the list of suggestions */
  placeholder: string;
  id?: string;
  invalid?: boolean;
  describedBy?: string;
}

export function SkillCombobox({
  value,
  onChange,
  onSelect,
  placeholder,
  id,
  invalid,
  describedBy,
}: SkillComboboxProps) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const debouncedQuery = useDebounce(value, 180);
  const listboxId = useId();

  const { data, isFetching } = useGetSkills({
    query: debouncedQuery.trim() ? debouncedQuery.trim() : undefined,
    size: 8,
  });

  const suggestions = useMemo(() => {
    const list = (data?.skills ?? []).filter(isSkill);
    if (!value.trim()) return list.slice(0, 8);
    const lower = value.trim().toLowerCase();
    return list.filter((s) => s.name.toLowerCase().includes(lower)).slice(0, 8);
  }, [data, value]);

  const expanded = open && suggestions.length > 0;
  // The list may have shrunk since the arrow keys were last used
  const active = expanded ? suggestions[activeIdx] : undefined;
  const optionId = (skill: { id: string }) => `${listboxId}-${skill.id}`;
  const activeId = active ? optionId(active) : undefined;

  // The list scrolls, and focus stays on the input: keep the active option in view
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeId]);

  const close = () => {
    setOpen(false);
    setActiveIdx(-1);
  };

  const select = (skill: { id: string; name: string }) => {
    onChange(skill.name);
    onSelect(skill);
    close();
  };

  const handleKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActiveIdx((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && active) {
      e.preventDefault();
      select(active);
    } else if (e.key === 'Escape') {
      close();
    }
  };

  return (
    <div className="relative">
      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={expanded}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActiveIdx(-1);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={close}
          onKeyDown={handleKey}
          placeholder={placeholder}
          className="h-10 w-full rounded-field border border-control bg-surface px-4 font-sans text-base text-foreground placeholder:text-muted transition-colors duration-150"
        />
        {isFetching && (
          <span className="absolute right-0 text-muted text-xs font-mono uppercase tracking-widest">
            …
          </span>
        )}
      </div>

      <div
        hidden={!expanded}
        // Keeps focus on the input, whose blur would close the list before the click lands
        onMouseDown={(e) => e.preventDefault()}
        className={cn(
          'absolute z-30 left-0 right-0 top-full mt-1.5',
          'bg-surface border border-line rounded-field shadow-card',
          'overflow-hidden max-h-72 overflow-y-auto'
        )}
      >
        <ul id={listboxId} role="listbox" aria-label={placeholder}>
          {suggestions.map((s, i) => (
            <li
              key={s.id}
              id={optionId(s)}
              role="option"
              aria-selected={activeIdx === i}
              onMouseEnter={() => setActiveIdx(i)}
              onClick={() => select(s)}
              className={cn(
                'w-full cursor-pointer px-3 py-2 flex items-baseline gap-3',
                'font-sans text-sm text-foreground transition-colors duration-100',
                activeIdx === i ? 'bg-brand-soft' : 'hover:bg-tint'
              )}
            >
              <span className="font-sans text-sm leading-tight text-foreground">{s.name}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
