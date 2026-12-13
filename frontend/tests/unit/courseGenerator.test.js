import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { generateLessonsFromFolder } from '../../server/utils/courseGenerator.js';
import { generateCourseId } from '../../server/utils/courseHelpers.js';

// Filesystem-driven tests for the lesson generator. Each test builds a
// throwaway course folder under os.tmpdir(), runs the real readdirSync code
// path, and asserts on the resulting lesson tree. Keeps the test honest:
// regressions in the extension filter or title-strip will fail here.
let tmpDir;
beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-cg-'));
});
afterEach(() => {
  delete process.env.SUBTITLE_LANGUAGE;
  delete process.env.SUBTITLE_LABEL;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

const touch = (relPath) => {
  const full = path.join(tmpDir, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, '');
};

describe('generateLessonsFromFolder', () => {
  it('uses the directory listing for present and missing subtitles in both layouts', async () => {
    touch('intro.mp4');
    touch('intro.srt');
    touch('Lesson/first.mp4');
    touch('Lesson/second.mp4');
    touch('Lesson/second.srt');
    const access = vi.spyOn(fs.promises, 'access');
    try {
      const lessons = await generateLessonsFromFolder(tmpDir);
      const videos = lessons.flatMap(lesson => lesson.videos);
      expect(videos.find(v => v.file === 'intro.mp4').subtitle).toBe('intro.vtt');
      expect(videos.find(v => v.file === 'first.mp4').subtitle).toBeUndefined();
      expect(videos.find(v => v.file === 'second.mp4').subtitle).toBe('second.vtt');
      expect(access).not.toHaveBeenCalled();
    } finally { access.mockRestore(); }
  });

  it('returns empty array for an empty folder', async () => {
    expect(await generateLessonsFromFolder(tmpDir)).toEqual([]);
  });

  it('groups root-level video files into a "Main Content" lesson', async () => {
    touch('01-intro.mp4');
    touch('02-second.mp4');
    const lessons = await generateLessonsFromFolder(tmpDir);
    expect(lessons).toHaveLength(1);
    expect(lessons[0]).toMatchObject({
      id: 'main-content',
      title: 'Main Content',
      folder: '',
    });
    expect(lessons[0].videos.map((v) => v.file)).toEqual(['01-intro.mp4', '02-second.mp4']);
  });

  it('surfaces .mkv files in lessons (regression guard for MKV support)', async () => {
    touch('Lesson 1/01-intro.mkv');
    const lessons = await generateLessonsFromFolder(tmpDir);
    const lesson1 = lessons.find((l) => l.title === 'Lesson 1');
    expect(lesson1).toBeDefined();
    expect(lesson1.videos).toEqual([{ title: '01-intro', file: '01-intro.mkv' }]);
  });

  it('surfaces .avi files in lessons', async () => {
    touch('Lesson 1/old-clip.avi');
    const lessons = await generateLessonsFromFolder(tmpDir);
    expect(lessons[0].videos).toEqual([{ title: 'old-clip', file: 'old-clip.avi' }]);
  });

  it('mixes .mp4 and .mkv siblings in the same lesson', async () => {
    touch('Lesson 1/01-intro.mp4');
    touch('Lesson 1/02-followup.mkv');
    const lessons = await generateLessonsFromFolder(tmpDir);
    const titles = lessons[0].videos.map((v) => v.file);
    expect(titles.sort()).toEqual(['01-intro.mp4', '02-followup.mkv']);
  });

  it('ignores extensions outside the supported set (.mov, .webm, .flv, .wmv, .srt, .pdf)', async () => {
    touch('Lesson 1/clip.mov');
    touch('Lesson 1/clip.webm');
    touch('Lesson 1/clip.flv');
    touch('Lesson 1/clip.wmv');
    touch('Lesson 1/clip.srt');
    touch('Lesson 1/notes.pdf');
    expect(await generateLessonsFromFolder(tmpDir)).toEqual([]);
  });

  it('strips any video extension from the title (not just .mp4)', async () => {
    touch('01-intro.mkv');
    touch('Lesson 1/02-followup.avi');
    const lessons = await generateLessonsFromFolder(tmpDir);
    const main = lessons.find((l) => l.id === 'main-content');
    const lesson1 = lessons.find((l) => l.title === 'Lesson 1');
    expect(main.videos[0].title).toBe('01-intro');
    expect(lesson1.videos[0].title).toBe('02-followup');
  });

  it('attaches a .vtt subtitle hint when a sibling .srt is present', async () => {
    touch('Lesson 1/01-intro.mkv');
    touch('Lesson 1/01-intro.srt');
    const lessons = await generateLessonsFromFolder(tmpDir);
    expect(lessons[0].videos[0]).toEqual({
      title: '01-intro',
      file: '01-intro.mkv',
      subtitle: '01-intro.vtt',
      subtitleLanguage: 'en',
      subtitleLabel: 'en',
    });
  });

  it('uses configured subtitle language metadata', async () => {
    process.env.SUBTITLE_LANGUAGE = 'ru';
    process.env.SUBTITLE_LABEL = 'Русский';
    touch('Lesson 1/01-intro.mp4');
    touch('Lesson 1/01-intro.srt');
    const lessons = await generateLessonsFromFolder(tmpDir);
    expect(lessons[0].videos[0]).toMatchObject({
      subtitle: '01-intro.vtt',
      subtitleLanguage: 'ru',
      subtitleLabel: 'Русский',
    });
  });

  it('skips empty lesson directories (no videos = no lesson row)', async () => {
    fs.mkdirSync(path.join(tmpDir, 'Lesson Empty'));
    touch('Lesson 1/01.mp4');
    const lessons = await generateLessonsFromFolder(tmpDir);
    expect(lessons.map((l) => l.title)).toEqual(['Lesson 1']);
  });

  it('replaces underscores with spaces in titles', async () => {
    touch('my_intro_clip.mp4');
    const lessons = await generateLessonsFromFolder(tmpDir);
    expect(lessons[0].videos[0].title).toBe('my intro clip');
  });

  it('never produces duplicate or empty lesson ids', async () => {
    touch('root.mp4');
    touch('Main Content/video.mp4');
    touch('日本語/video.mp4');
    touch('1. Intro/video.mp4');
    touch('1 - Intro/video.mp4');

    const lessons = await generateLessonsFromFolder(tmpDir);
    const ids = lessons.map(lesson => lesson.id);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('generateCourseId', () => {
  it('preserves the legacy id for safe ASCII names', () => {
    expect(generateCourseId('Course Alpha 2')).toBe('course-alpha-2');
  });

  it('returns deterministic non-empty ids for non-Latin and punctuation-only names', () => {
    expect(generateCourseId('日本語')).toMatch(/^日本語-[a-f0-9]{8}$/);
    expect(generateCourseId('!!!')).toMatch(/^course-[a-f0-9]{8}$/);
    expect(generateCourseId('日本語')).toBe(generateCourseId('日本語'));
  });

  it('keeps names that used to collide distinct', () => {
    expect(generateCourseId('C++')).not.toBe(generateCourseId('C#'));
  });
});
