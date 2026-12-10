import { describe, expect, it } from 'vitest';
import { validatePrerequisites } from '../../../src/modules/content/domain/prerequisites';

describe('book prerequisite validation', () => {
  it('accepts known acyclic prerequisites', () => {
    expect(
      validatePrerequisites([
        { id: 'database', prerequisites: [] },
        { id: 'testing', prerequisites: ['database'] },
      ]),
    ).toEqual([]);
  });

  it('reports missing references and cycles with the involved ids', () => {
    expect(
      validatePrerequisites([
        { id: 'database', prerequisites: ['missing'] },
        { id: 'testing', prerequisites: ['agents'] },
        { id: 'agents', prerequisites: ['testing'] },
      ]),
    ).toEqual(
      expect.arrayContaining([
        expect.stringContaining('missing'),
        expect.stringContaining('testing'),
        expect.stringContaining('agents'),
      ]),
    );
  });
});
