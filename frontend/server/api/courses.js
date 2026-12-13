import { defineEventHandler, getQuery } from 'h3';
import { getDb } from '../utils/db';
import { queryCourseCatalog } from '../utils/courseCatalog.js';
import { parseNewBadgeDays, isWithinNewWindow } from '../utils/recencyHelpers.js';
import { requireAuth } from '../utils/authz.js';
import { loadProgressData } from '../utils/userCourseProgress.js';
export default defineEventHandler(event => {
  const user = requireAuth(event);
  const query = getQuery(event);
  const db = getDb();
  // The library requests compact cards scoped to the signed-in user. Keep
  // videoIds for clients that use the original catalog without a view.
  const view = ['all', 'inProgress', 'favorites', 'completed'].includes(query.view) ? query.view : undefined;
  let progress;
  let progressUnavailable = false;
  if (view) {
    try {
      progress = loadProgressData(db, user.id) || {};
    } catch (error) {
      // The unfiltered library remains usable even if an old progress
      // record cannot be decoded. Never pass a false empty state as saved.
      if (view !== 'all') throw error;
      progressUnavailable = true;
      progress = {};
    }
  }
  const result = queryCourseCatalog(db, {
    view,
    progress,
    sort: query.sort === 'newest' ? 'newest' : 'title',
    category: typeof query.category === 'string' ? query.category : '',
    search: typeof query.search === 'string' ? query.search : '',
    page: Math.min(Math.max(parseInt(query.page) || 1, 1), 1000000),
    limit: Math.min(Math.max(parseInt(query.limit) || 9, 1), 100)
  });
  if (progressUnavailable) result.progressUnavailable = true;
  const days = parseNewBadgeDays(process.env.NEW_BADGE_DAYS);
  for (const course of result.items) course.isNew = isWithinNewWindow(course.created_at, days, Date.now());
  return result;
});
