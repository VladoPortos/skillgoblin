import { summarizeVideoProgress } from './userCourseProgress.js';

const registeredDatabases = new WeakSet();

// Work only with the indexed video IDs. A user's old progress may reference
// removed videos, so counting keys in their saved map isn't sufficient.
function matchingIds(db, view, progress) {
  const ids = Object.keys(progress);
  if (view === 'favorites') return ids.filter(id => progress[id]?.favorite);
  const matches = [];
  const candidates = db.prepare(`SELECT id, video_ids FROM courses
    WHERE available = 1 AND id IN (SELECT value FROM json_each(?))`);
  for (const row of candidates.iterate(JSON.stringify(ids))) {
    const summary = summarizeVideoProgress(JSON.parse(row.video_ids), progress[row.id]);
    if (view === 'completed' ? summary.complete : summary.started && !summary.complete) matches.push(row.id);
  }
  return matches;
}

export function queryCourseCatalog(db, { sort = 'title', category, search = '', page = 1, limit = 9, view = 'all', progress } = {}) {
  if (!registeredDatabases.has(db)) {
    db.function('unicode_lower', { deterministic: true }, value => String(value ?? '').toLowerCase());
    registeredDatabases.add(db);
  }
  const where = ['available = 1'];
  const args = [];
  if (view !== 'all') {
    where.push('id IN (SELECT value FROM json_each(?))');
    args.push(JSON.stringify(matchingIds(db, view, progress)));
  }
  const categoryExpr = "coalesce(nullif(category, ''), 'Uncategorized')";
  const categoryCounts = Object.create(null);
  categoryCounts.all = 0;
  for (const row of db.prepare(`SELECT ${categoryExpr} AS category, count(*) AS count
    FROM courses WHERE ${where.join(' AND ')} GROUP BY ${categoryExpr}`).all(...args)) {
    categoryCounts[row.category] = row.count;
    categoryCounts.all += row.count;
  }
  if (category && category !== 'all') { where.push(`${categoryExpr} = ?`); args.push(category); }
  if (search) {
    where.push("(instr(unicode_lower(coalesce(title,'')), ?) > 0 OR instr(unicode_lower(coalesce(description,'')), ?) > 0 OR instr(unicode_lower(coalesce(category,'')), ?) > 0)");
    args.push(...Array(3).fill(search.toLowerCase()));
  }
  const clause = where.join(' AND ');
  const totalItems = search ? db.prepare('SELECT COUNT(*) AS count FROM courses WHERE ' + clause).get(...args).count
    : categoryCounts[category || 'all'] ?? 0;
  const totalPages = Math.ceil(totalItems / limit);
  const currentPage = Math.min(page, totalPages || 1);
  const order = sort === 'newest' ? 'created_at DESC, id ASC' : 'title ASC, id ASC';
  const items = db.prepare(`SELECT id, title, description, ${categoryExpr} AS category,
      thumbnail, release_date AS releaseDate, created_at, video_count AS videoCount, video_ids,
      CASE WHEN json_valid(data) THEN coalesce(json_extract(data, '$.lastUpdate'), updated_at)
        ELSE updated_at END AS lastUpdate
    FROM courses WHERE ${clause} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .all(...args, limit, (currentPage - 1) * limit).map(({ video_ids, ...row }) => {
      const videoIds = JSON.parse(video_ids);
      if (!progress) return { ...row, videoIds };
      const saved = progress[row.id];
      return { ...row, favorite: !!saved?.favorite, ...summarizeVideoProgress(videoIds, saved) };
    });
  return { totalItems, totalPages, currentPage, pageSize: limit, items, categoryCounts, lastUpdate: Date.now() };
}
