import { scanCoursesOnStartup, setupFileWatcher, closeCourseWatchers, watcherInterval } from '../utils/courseWatcher';

// Nitro server plugin — kicks off the startup course scan (fire-and-forget)
// and starts the single chokidar watcher instance. This is the ONE place
// CHOKIDAR_POLLING_INTERVAL is parsed; setting it to 0 disables the watcher.
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('close', closeCourseWatchers);
  scanCoursesOnStartup().catch((error) => {
    console.error('Startup course scan failed:', error);
  });

  const watcher = setupFileWatcher(watcherInterval(process.env.CHOKIDAR_POLLING_INTERVAL));
  console.log('Library watcher:', !watcher ? 'disabled' :
    watcher.options.usePolling ? `polling every ${watcher.options.interval} ms` : 'native filesystem events');
});
