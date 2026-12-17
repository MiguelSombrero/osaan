import { describe, expect, it } from 'vitest';
import { toEmployeeSearchResults } from '../api';

describe('toEmployeeSearchResults', () => {
  it('keeps the service\'s order and each person\'s skills as they came', () => {
    const results = toEmployeeSearchResults([
      { id: 'b', firstName: 'Bo', lastName: 'Bell', skills: [{ skillId: 's2', skillName: 'Docker', rating: 4 }, { skillId: 's1', skillName: 'Java', rating: 5 }] },
      { id: 'a', firstName: 'Al', lastName: 'Ant', skills: [] },
    ]);

    expect(results.map((r) => r.id)).toEqual(['b', 'a']);
    expect(results[0].skills.map((s) => s.skillName)).toEqual(['Docker', 'Java']);
  });

  it('leaves out a person without a name, and a skill without a name or a rating, and copes with no skills at all', () => {
    const results = toEmployeeSearchResults([
      { id: 'a', firstName: 'Al' },
      { id: 'b', firstName: 'Bo', lastName: 'Bell', skills: [{ skillId: 's1', rating: 3 }, { skillId: 's2', skillName: 'Java' }, { skillId: 's3', skillName: 'Go', rating: 2 }] },
      { id: 'c', firstName: 'Cy', lastName: 'Cox' },
    ]);

    expect(results.map((r) => r.id)).toEqual(['b', 'c']);
    expect(results[0].skills).toEqual([{ skillId: 's3', skillName: 'Go', rating: 2 }]);
    expect(results[1].skills).toEqual([]);
  });
});
