import { addVideoIds } from './videoIdentity.js';
import fs from 'fs';
import path from 'path';
import {
  generateCourseId,
  generateLegacyId,
  shortStableHash,
  naturalSort,
  VIDEO_EXTENSIONS
} from './courseHelpers';
import { applyCourseJsonOverride } from './courseJsonOverride.js';

function isVideoFile(name) {
  return VIDEO_EXTENSIONS.has(path.extname(name).toLowerCase());
}

function stripVideoExt(name) {
  return name.replace(/\.[^.]+$/, '');
}

// Both the course root and lesson folders have already been listed. Avoid
// an extra filesystem request per video, particularly on network shares.
async function videosInFolder(folder, entries) {
  const subtitles = new Set(entries
    .filter(entry => !entry.isDirectory() && entry.name.toLowerCase().endsWith('.srt'))
    .map(entry => entry.name));
  const folded = new Set([...subtitles].map(name => name.toLowerCase()));
  const language = String(process.env.SUBTITLE_LANGUAGE || 'en').trim() || 'en';
  const label = String(process.env.SUBTITLE_LABEL || language).trim() || language;
  const videos = [];
  for (const entry of entries) {
    if (entry.isDirectory() || !isVideoFile(entry.name)) continue;
    const base = stripVideoExt(entry.name);
    const video = { title: base.replace(/_/g, ' '), file: entry.name };
    const sibling = base + '.srt';
    let hasSubtitle = subtitles.has(sibling);
    // If only the case differs, ask the mounted filesystem whether the
    // exact path used by the VTT endpoint will resolve.
    if (!hasSubtitle && folded.has(sibling.toLowerCase())) {
      try {
        await fs.promises.access(path.join(folder, sibling));
        hasSubtitle = true;
      } catch { /* Distinct names on a case-sensitive filesystem. */ }
    }
    if (hasSubtitle) {
      video.subtitle = base + '.vtt';
      video.subtitleLanguage = language;
      video.subtitleLabel = label;
    }
    videos.push(video);
  }
  return videos.sort((a, b) => naturalSort(a, b));
}

// Function to generate lessons from the folder structure
export const generateLessonsFromFolder = async (coursePath) => {
  const lessons = [];

  const items = await fs.promises.readdir(coursePath, { withFileTypes: true });
  const lessonDirs = items
    .filter((item) => item.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  const introVideos = await videosInFolder(coursePath, items);
  if (introVideos.length) {
    lessons.push({
      id: 'main-content',
      title: 'Main Content',
      folder: '',
      videos: introVideos,
    });
  }

  const usedLessonIds = new Set(lessons.map(lesson => lesson.id));

  for (const lessonDir of lessonDirs) {
    const lessonPath = path.join(coursePath, lessonDir.name);
    const lessonEntries = await fs.promises.readdir(lessonPath, { withFileTypes: true });
    const lessonVideos = await videosInFolder(lessonPath, lessonEntries);

    if (lessonVideos.length > 0) {
      // Keep old non-empty lesson IDs so existing progress remains attached.
      // Only empty or colliding IDs move to a deterministic hashed form.
      let lessonId = generateLegacyId(lessonDir.name);
      if (!lessonId) lessonId = generateCourseId(lessonDir.name);
      if (usedLessonIds.has(lessonId)) {
        lessonId = `${lessonId || 'lesson'}-${shortStableHash(lessonDir.name)}`;
      }
      let suffix = 2;
      const baseLessonId = lessonId;
      while (usedLessonIds.has(lessonId)) {
        lessonId = `${baseLessonId}-${suffix++}`;
      }
      usedLessonIds.add(lessonId);

      lessonVideos.sort((a, b) => naturalSort(a, b));

      lessons.push({
        id: lessonId,
        title: lessonDir.name,
        folder: lessonDir.name,
        videos: lessonVideos,
      });
    }
  }

  lessons.sort((a, b) => naturalSort(a, b));
  return lessons;
};

// Generate course metadata from folder structure, then layer course.json
// overrides on top so the operator's intent wins over auto-detection.
export const generateCourseJson = async (courseDir, coursePath) => {
  const courseId = generateCourseId(courseDir);
  const lessons = await generateLessonsFromFolder(coursePath);

  const autoDetected = {
    id: courseId,
    title: courseDir,
    description: `Course: ${courseDir}`,
    thumbnail: 'thumbnail.png',
    category: 'Uncategorized',
    releaseDate: new Date().toISOString().split('T')[0],
    lessons,
    lastUpdate: Date.now(),
  };

  const merged = applyCourseJsonOverride(coursePath, autoDetected);
  return addVideoIds(merged);
};
