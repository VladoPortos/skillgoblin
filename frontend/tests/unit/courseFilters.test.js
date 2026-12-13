import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import initial from '../../server/migrations/001_initial.js';
import availability from '../../server/migrations/007_library_availability.js';
import { queryCourseCatalog } from '../../server/utils/courseCatalog.js';

let db;
const progress = {
  a: { favorite: true, completed: { 'v-a': true } },
  b: { favorite: true, progress: { 'v-b': 45 } },
  z: { favorite: true, completed: { removed: true } },
  hidden: { favorite: true, progress: { 'v-hidden': 15 } },
};
function catalog(options = {}) {
  return queryCourseCatalog(db, { view: 'favorites', progress, ...options });
}

describe('filtered library views', () => {
  beforeEach(() => {
    db = new Database(':memory:');
    initial.up(db);
    availability.up(db);
    const insert = db.prepare(`INSERT INTO courses
      (id,title,folder_name,description,category,created_at,data,video_ids,video_count,available)
      VALUES (?,?,?,?,?,?,'{}',?,1,?)`);
    for (const [id, title, description, category, year] of [
      ['z', 'Zulu', 'General', 'Design', '2025'],
      ['a', 'Alpha', 'General', '', '2026'],
      ['b', 'Beta', 'Needle topic', 'Design', '2024'],
      ['hidden', 'Hidden', 'Needle topic', 'Design', '2023']
    ]) insert.run(id, title, id, description, category, year + '-01-01', JSON.stringify(['v-' + id]), Number(id !== 'hidden'));
  });
  afterEach(() => db.close());

  it('filters descriptions and categories before paginating, including empty categories', () => {
    expect(catalog({ search: 'needle' }).items.map(c => c.id)).toEqual(['b']);
    expect(catalog({ category: 'Design' }).items.map(c => c.id)).toEqual(['b', 'z']);
    expect(catalog({ category: 'Uncategorized' }).items.map(c => c.id)).toEqual(['a']);
    expect(catalog({ page: 5, limit: 1, category: 'Design' })).toMatchObject({
      totalItems: 2, totalPages: 2, currentPage: 2, items: [{ id: 'z' }]
    });
  });
  it('sorts by title and newest, retaining only the current user’s favorites', () => {
    expect(catalog().items.map(c => c.id)).toEqual(['a', 'b', 'z']);
    expect(catalog({ sort: 'newest' }).items.map(c => c.id)).toEqual(['a', 'z', 'b']);
    expect(catalog({ progress: {} }).items).toEqual([]);
  });
  it('separates active and complete courses using only current, available videos', () => {
    const active = catalog({ view: 'inProgress' });
    expect(active.categoryCounts).toEqual({ all: 1, Design: 1 });
    expect(active.items).toMatchObject([{ id: 'b', percentage: 45, favorite: true, started: true, complete: false }]);
    expect(active.items[0]).not.toHaveProperty('videoIds');
    expect(active.items[0]).not.toHaveProperty('lessons');
    expect(catalog({ view: 'completed' }).items).toMatchObject([{ id: 'a', percentage: 100, complete: true }]);
    expect(catalog({ view: 'all', progress: {} }).items).toHaveLength(3);
  });
});
