import fs from 'fs';
import { LRUCache } from 'lru-cache';
import path from 'path';
import { defineEventHandler, getRequestURL, createError, setResponseHeader, getRequestHeaders } from 'h3';
import zlib from 'zlib';
import { getDb } from '../../utils/db'; // Added for database access
import { getContentDir, generateCourseId, resolveCourseById, resolveCourseDir, resolvePathInCourse, assertResolvedInside, VIDEO_EXTENSIONS } from '../../utils/courseHelpers';
import { loadThumbnail } from '../../utils/thumbnailUtils';
import { parseSingleByteRange } from '../../utils/httpRange.js';
import { requireAuth } from '../../utils/authz.js';

const MAX_CHUNK_SIZE = 2 * 1024 * 1024; // 2MB maximum chunk size

// Lazy TTL checks keep idle servers asleep. Both caches also have hard
// limits so expired entries cannot accumulate between requests.
const MAX_CACHED_CHUNK_SIZE = 512 * 1024;
const contentChunkCache = new LRUCache({
  max: 100, maxSize: 50 * 1024 * 1024, sizeCalculation: data => data.length,
  ttl: 5 * 60_000, updateAgeOnGet: true
});
const thumbnailCache = new LRUCache({
  max: 50, ttl: 10 * 60_000, updateAgeOnGet: true
});

// Get content chunk from cache or read from file
const getContentChunk = async (filePath, fileVersion, start, end) => {
  const chunkKey = `${filePath}:${fileVersion}:${start}-${end}`;
  const chunkSize = end - start + 1;
  
  if (chunkSize <= MAX_CACHED_CHUNK_SIZE) {
    const cached = contentChunkCache.get(chunkKey);
    if (cached) return cached;
  }

  // Read the content chunk
  const handle = await fs.promises.open(filePath, 'r');
  let buffer;
  try {
    buffer = Buffer.alloc(chunkSize);
    const { bytesRead } = await handle.read(buffer, 0, chunkSize, start);
    buffer = buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
  
  if (chunkSize <= MAX_CACHED_CHUNK_SIZE && buffer.length === chunkSize) {
    contentChunkCache.set(chunkKey, buffer);
  }

  return buffer;
};

// Check if compression should be used
const shouldCompress = (req, contentType) => {
  const acceptEncoding = req.headers['accept-encoding'] || '';
  
  // Only compress certain content types
  const compressibleTypes = [
    'text/', 'application/javascript', 'application/json', 
    'application/xml', 'image/svg+xml'
  ];
  
  // Don't compress already compressed formats
  const alreadyCompressed = [
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'audio/mp3', 'audio/mpeg'
  ];
  
  // Check if content type is compressible
  const isCompressible = compressibleTypes.some(type => contentType.includes(type));
  const isAlreadyCompressed = alreadyCompressed.some(type => contentType === type);
  
  return isCompressible && !isAlreadyCompressed && acceptEncoding.includes('gzip');
};

export default defineEventHandler(async (event) => {
  requireAuth(event);
  let fileStream = null;
  const db = getDb(); // Get DB connection instance
  
  try {
    // Get the requested path
    const url = getRequestURL(event);
    const pathSegments = url.pathname.split('/').filter(Boolean);
    
    // Remove 'api' and 'content' from the path
    pathSegments.shift(); // Remove 'api'
    pathSegments.shift(); // Remove 'content'
    
    // Decode URL components to handle spaces and special characters
    const decodedSegments = pathSegments.map(segment => decodeURIComponent(segment));
    
    const courseIdFromPath = decodedSegments[0]; // Get potential course ID from path
    
    // --- BEGIN THUMBNAIL HANDLING --- 
    if (decodedSegments.length === 2 && decodedSegments[1] === 'thumbnail.png') {
      const courseId = courseIdFromPath;
      // Include the request URL's query string in the cache key
      const queryString = event.node.req.url.split('?')[1] || '';
      const cacheKey = `thumbnail:${courseId}:${queryString}`;
      const cached = thumbnailCache.get(cacheKey);
      const result = cached || await loadThumbnail(db, courseId);
      if (!cached) thumbnailCache.set(cacheKey, result);
      const { data: dataToServe, isPlaceholder } = result;

      setResponseHeader(event, 'Content-Type', 'image/png');
      setResponseHeader(event, 'Content-Length', dataToServe.length);
      // Use no-cache for thumbnails to ensure revalidation
      setResponseHeader(event, 'Cache-Control', 'private, no-cache, must-revalidate');
      setResponseHeader(event, 'Pragma', 'no-cache');
      setResponseHeader(event, 'Expires', '0');
      setResponseHeader(event, 'X-Content-Source', cached ? 'Cache' : isPlaceholder ? 'Placeholder' : 'Database');
      return dataToServe; // End request handling for thumbnails
    }
    // --- END THUMBNAIL HANDLING ---
    
    // --- BEGIN NON-THUMBNAIL FILE HANDLING (Filesystem based) ---
    // Find the actual folder name that matches the course ID
    let actualCourseFolder = null;
    let courseDir = null;
    try {
      ({ folderName: actualCourseFolder, courseDir } = resolveCourseById(db, courseIdFromPath));
    } catch (err) {
      if (err?.statusCode !== 404) throw err;
      // Fallback: Scan directories if not found in DB (legacy support? or error?)
      console.warn(`Course ID ${courseIdFromPath} not found in DB or missing folder_name, attempting filesystem scan...`);
      const courseDirs = (await fs.promises.readdir(getContentDir(), { withFileTypes: true }))
        .filter(dirent => dirent.isDirectory())
        .map(dirent => dirent.name);
      for (const dir of courseDirs) {
        if (generateCourseId(dir) === courseIdFromPath) {
          actualCourseFolder = dir;
          break;
        }
      }
    }

    if (!actualCourseFolder) {
      console.error(`Course folder could not be determined for ID: ${courseIdFromPath}`);
      throw createError({
        statusCode: 404,
        statusMessage: 'Course not found'
      });
    }

    // Construct the path to the content file
    if (!courseDir) {
      try {
        courseDir = resolveCourseDir(actualCourseFolder);
      } catch (err) {
        throw createError({ statusCode: 400, statusMessage: 'Invalid course folder' });
      }
    }
    let filePath;
    try {
      filePath = resolvePathInCourse(courseDir, ...decodedSegments.slice(1));
    } catch (err) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid content path' });
    }

    // Get file stats (a single stat doubles as the existence check)
    let stats = null;
    try {
      stats = await fs.promises.stat(filePath);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }

    // .vtt requests: if the file doesn't exist on disk but a sibling .srt does,
    // convert and serve. This lets operators drop an .srt next to the video and
    // have the player consume a real WebVTT track.
    if (!stats && path.extname(filePath).toLowerCase() === '.vtt') {
      const srtCandidate = filePath.slice(0, -4) + '.srt';
      // Symlink-safe: reject an .srt that resolves outside the course root.
      assertResolvedInside(courseDir, srtCandidate);
      try {
        const { convertSrtFileToVtt } = await import('../../utils/srtToVtt.js');
        const vttBuffer = await convertSrtFileToVtt(srtCandidate, fs);
        setResponseHeader(event, 'Content-Type', 'text/vtt; charset=utf-8');
        setResponseHeader(event, 'Content-Length', vttBuffer.length);
        setResponseHeader(event, 'Cache-Control', 'private, max-age=600');
        return vttBuffer;
      } catch (err) {
        if (err && err.code === 'ENOENT') {
          // No .srt sibling — fall through to the normal not-found handling below.
        } else {
          console.error(`SRT to VTT conversion failed for ${srtCandidate}:`, err);
          throw createError({ statusCode: 500, statusMessage: 'Subtitle conversion failed' });
        }
      }
    }
    // Check if the file exists
    if (!stats) {
      console.error(`File not found (non-thumbnail): ${filePath}`);
      throw createError({
        statusCode: 404,
        statusMessage: 'File not found'
      });
    }

    // Symlink-safe containment: the lexical resolvePathInCourse guard above
    // can be defeated by a symlink component (e.g. a course containing
    // `jump -> /etc`). Re-verify the real, symlink-resolved path is still
    // inside the course directory before we open it. Throws 400 on escape.
    assertResolvedInside(courseDir, filePath);

    // Determine content type based on file extension
    let contentType = 'application/octet-stream';
    // Active/markup content must never render inline on our own origin: a
    // malicious course bundle could otherwise run same-origin script against
    // the authenticated (possibly admin) viewer and drive the admin APIs.
    // We force a download (Content-Disposition: attachment) for those types.
    let forceDownload = false;
    const ext = path.extname(filePath).toLowerCase();

    // We label all video extensions as video/mp4 because mainstream desktop
    // browsers decode by codec rather than by container, so an .mkv or .avi
    // holding H.264+AAC plays fine.
    const isVideo = VIDEO_EXTENSIONS.has(ext);

    if (isVideo) {
      contentType = 'video/mp4';
    } else if (ext === '.jpg' || ext === '.jpeg') {
      contentType = 'image/jpeg';
    } else if (ext === '.png') {
      contentType = 'image/png';
    } else if (ext === '.css') {
      contentType = 'text/css';
    } else if (ext === '.json') {
      contentType = 'application/json';
    } else if (ext === '.vtt') {
      // Subtitle track consumed by <track> — must stay inline text/vtt.
      contentType = 'text/vtt; charset=utf-8';
    } else if (ext === '.svg') {
      // Keep the image type so <img src="…​.svg"> subresources still render
      // (nosniff requires a real image type), but force download on a
      // top-level navigation so a script-bearing SVG can't execute here.
      contentType = 'image/svg+xml';
      forceDownload = true;
    } else if (ext === '.html' || ext === '.htm' || ext === '.xhtml' ||
               ext === '.js' || ext === '.mjs' || ext === '.xml') {
      contentType = 'application/octet-stream';
      forceDownload = true;
    } else {
      // Unknown extension — download rather than let the browser guess.
      forceDownload = true;
    }

    // Set content type header
    setResponseHeader(event, 'Content-Type', contentType);
    if (forceDownload) {
      setResponseHeader(
        event,
        'Content-Disposition',
        `attachment; filename="${encodeURIComponent(path.basename(filePath))}"`
      );
    }

    // Common headers for all responses
    setResponseHeader(event, 'Connection', 'keep-alive');
    setResponseHeader(event, 'X-Content-Type-Options', 'nosniff');
    
    // Check if we should use compression
    const useCompression = shouldCompress(event.node.req, contentType);
    
    // Handle video streaming with proper range support
    if (isVideo) {
      // Cache identity must describe the current file, not just its path.
      // Course managers commonly replace a video in place; without this
      // version, an identical range request can return bytes cached from the
      // previous file for up to five minutes.
      const fileVersion = `${stats.dev}:${stats.ino}:${stats.size}:${stats.mtimeMs}:${stats.ctimeMs}`;
      setResponseHeader(event, 'Accept-Ranges', 'bytes');
      
      // Add caching headers for videos
      setResponseHeader(event, 'Cache-Control', 'private, max-age=3600'); // 1 hour cache
      
      const range = getRequestHeaders(event).range;
      
      // If range header exists
      if (range) {
        const parsedRange = parseSingleByteRange(range, stats.size, MAX_CHUNK_SIZE);
        if (!parsedRange) {
          setResponseHeader(event, 'Content-Range', `bytes */${stats.size}`);
          throw createError({ statusCode: 416, statusMessage: 'Range Not Satisfiable' });
        }
        const { start, end } = parsedRange;
        
        const chunkSize = (end - start) + 1;

        // Set headers for range response
        setResponseHeader(event, 'Content-Range', `bytes ${start}-${end}/${stats.size}`);
        setResponseHeader(event, 'Content-Length', chunkSize);
        event.node.res.statusCode = 206; // Partial content
        
        try {
          // Get content chunk from cache or file
          const buffer = await getContentChunk(filePath, fileVersion, start, end);
          
          
          // Send the buffer directly
          return buffer;
        } catch (err) {
          console.error(`Error reading file range: ${err.message}`);
          throw createError({
            statusCode: 500,
            statusMessage: 'Error reading file'
          });
        }
      } else {
        // For full file requests, we'll still use streams but with better error handling
        setResponseHeader(event, 'Content-Length', stats.size);
        
        // For large files, encourage clients to use range requests instead
        if (stats.size > 20 * 1024 * 1024) { // 20MB
          return createError({
            statusCode: 413,
            statusMessage: 'Request Entity Too Large - Use Range Requests'
          });
        }
        
        // For smaller files, serve them directly
        fileStream = fs.createReadStream(filePath, {
          highWaterMark: 128 * 1024 // Increased buffer size to 128KB
        });
      }
    } else {
      // For non-video files, set content length
      
      // Add appropriate caching for static assets
      if (['.jpg', '.jpeg', '.png'].includes(ext)) {
        // Check if this is a thumbnail.png file - if so, prevent caching
        if (path.basename(filePath) === 'thumbnail.png') {
          // No caching for thumbnails
          setResponseHeader(event, 'Cache-Control', 'private, no-store, no-cache, must-revalidate, max-age=0');
          setResponseHeader(event, 'Pragma', 'no-cache');
          setResponseHeader(event, 'Expires', '0');
        } else {
          // Regular caching for other images
          setResponseHeader(event, 'Cache-Control', 'private, max-age=86400'); // 24 hours
        }
      } else if (['.js', '.css'].includes(ext)) {
        setResponseHeader(event, 'Cache-Control', 'private, max-age=3600'); // 1 hour
      }
      
      // Apply compression if appropriate
      if (useCompression) {
        setResponseHeader(event, 'Content-Encoding', 'gzip');
        fileStream = fs.createReadStream(filePath);
        return fileStream.pipe(zlib.createGzip());
      } else {
        setResponseHeader(event, 'Content-Length', stats.size);
        fileStream = fs.createReadStream(filePath);
      }
    }
    
    if (fileStream) {
      // Handle connection close to clean up resources
      event.node.req.on('close', () => {
        if (fileStream) {
          fileStream.destroy();
        }
      });
      
      // Handle errors on the request
      event.node.req.on('error', (err) => {
        console.error(`Request error, cleaning up file stream for: ${filePath}`, err);
        if (fileStream) {
          fileStream.destroy();
        }
      });
      
      // Handle errors on the stream
      fileStream.on('error', (err) => {
        console.error(`Stream error for: ${filePath}`, err);
        fileStream.destroy();
        
        if (!event.node.res.headersSent) {
          event.node.res.statusCode = 500;
          event.node.res.end('Internal Server Error');
        }
      });
      
      // Return the file stream
      return fileStream;
    }
  } catch (error) {
    // Clean up file stream on error
    if (fileStream) {
      fileStream.destroy();
    }

    // Already-shaped h3 errors carry an intentional status/message; anything
    // else stays generic so internals don't leak to clients.
    if (error && error.statusCode) {
      throw error;
    }
    console.error('Error serving content:', error);
    throw createError({
      statusCode: 500,
      statusMessage: 'Internal Server Error'
    });
  }
});
