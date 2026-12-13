import { defineEventHandler } from 'h3';
import { getDb } from '../../utils/db';

export default defineEventHandler(() => {
  getDb().prepare('SELECT 1 FROM users LIMIT 1').get();
  return { ok: true };
});
