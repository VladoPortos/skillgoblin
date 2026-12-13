<template>
  <div class="min-h-screen bg-gray-50 dark:bg-gray-900 min-w-[320px]">
    <CourseHeader
      :course="course"
      :total-videos="totalVideos"
      :can-save="progressHydrated"
      :is-favorite="isFavorite"
      :user="userObject"
      @toggle-favorite="toggleFavorite"
      @mark-completed="markCourseCompleted"
      @reset-progress="resetDialog.showModal()"
      @logout="handleLogout"
      @delete="showDeleteConfirm = true"
      @manage="showUserManagement = true"
      @admin="showAdminPanel = true"
      @rescan="showRescanConfirm = true"
    />

    <dialog ref="resetDialog" aria-labelledby="reset-title" class="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-white dark:bg-gray-800 text-inherit p-6 backdrop:bg-black/60">
      <h2 id="reset-title" class="font-semibold text-xl">Reset course progress?</h2>
      <p class="my-4 text-sm text-gray-600 dark:text-gray-300 [overflow-wrap:anywhere]">This clears all completed videos and saved positions in {{ course.title }}.</p>
      <form method="dialog" class="flex justify-end gap-3">
        <button class="px-4 py-2 rounded-lg border dark:border-gray-600" autofocus>Cancel</button>
        <button type="button" class="px-4 py-2 rounded-lg bg-red-600 text-white" @click="resetCourseProgress">Reset progress</button>
      </form>
    </dialog>

    <!-- Delete-account confirmation -->
    <ConfirmationModal
      v-if="showDeleteConfirm"
      title="Delete Account"
      message="Are you sure you want to delete your account? This action cannot be undone and all your progress will be lost."
      confirm-button-text="Delete Account"
      cancel-button-text="Cancel"
      confirm-button-color="red"
      :show="showDeleteConfirm"
      :is-loading="isDeleting"
      loading-text="Deleting..."
      @confirm="deleteAccount"
      @cancel="showDeleteConfirm = false"
    />

    <!-- My Profile modal (personal: name, avatar, password, PIN) -->
    <UserManagement
      v-if="showUserManagement"
      :show="showUserManagement"
      :user="userObject"
      @close="showUserManagement = false"
      @updated="showUserManagement = false"
    />

    <!-- Admin Panel modal (admin-only entry; server enforces authz) -->
    <AdminPanel
      v-if="showAdminPanel"
      :show="showAdminPanel"
      @close="showAdminPanel = false"
    />

    <!-- Rescan confirmation -->
    <RescanConfirmModal
      v-if="showRescanConfirm"
      v-model="preserveMetadata"
      :show="showRescanConfirm"
      @confirm="confirmRescan"
      @cancel="showRescanConfirm = false"
    />
    
    <main class="max-w-[1440px] mx-auto py-4 sm:py-6 px-4 sm:px-6 lg:px-8">
      <div
        v-if="courseLoadError"
        role="alert"
        class="mb-4 mx-4 sm:mx-0 rounded-md border border-red-400/60 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-900 dark:text-red-100"
      >
        <p>Could not load this course. Check the server connection and try again.</p>
        <button
          type="button"
          data-testid="retry-course-load"
          class="mt-2 font-semibold underline rounded focus:outline-none focus:ring-2 focus:ring-red-500"
          @click="loadCourse"
        >Retry</button>
      </div>

      <div
        v-if="!courseLoadError && progressLoadError"
        role="alert"
        class="mb-4 mx-4 sm:mx-0 rounded-md border border-amber-400/60 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm text-amber-900 dark:text-amber-100"
      >
        <p>Your saved progress could not be loaded. Playback changes will not be saved until it is available.</p>
        <button
          type="button"
          class="mt-2 font-semibold underline focus:outline-none focus:ring-2 focus:ring-amber-500 rounded"
          data-testid="retry-progress-load"
          @click="retryProgressLoad"
        >Retry</button>
      </div>

      <div v-if="progressHydrated && saveState === 'error'" class="mb-3 flex flex-wrap items-center gap-3 text-sm text-amber-800 dark:text-amber-200" role="status" aria-live="polite" data-testid="progress-save-status">
        <span>Progress could not be saved. Retrying…</span>
        <button type="button" class="underline font-semibold rounded focus-visible:ring-2 focus-visible:ring-primary-500" @click="flushProgressSave">Retry now</button>
        <span v-if="localSaveWarning">Keep this tab open while retrying; unsaved progress cannot be backed up in this browser.</span>
      </div>

      <div v-if="!courseLoadError" class="grid items-start gap-6"
        :class="!widePlayer && course.lessons?.length ? 'lg:grid-cols-[minmax(0,1fr)_minmax(21rem,29%)]' : ''">
        <section class="min-w-0" aria-label="Video player">
          <VideoPlayer
            v-if="course.lessons?.length || !course.id"
            ref="videoPlayer"
            :wide="widePlayer"
            @toggle-wide="widePlayer = !widePlayer"
            :src="currentVideoUrl"
            :autoplay="false"
            :current-time="currentTimeForPlayer"
            :subtitle-src="subtitleSrc"
            :subtitle-language="currentVideo?.subtitleLanguage || 'en'"
            :subtitle-label="currentVideo?.subtitleLabel || currentVideo?.subtitleLanguage || 'en'"
            @timeupdate="updateProgress"
            @ended="markAsCompleted"
            @pause="flushProgressSave"
            @seeked="flushProgressSave"
            @loadedmetadata="handleVideoLoaded"
            @start-from-beginning="startFromBeginning"
          />
          <div v-else class="rounded-xl bg-white dark:bg-gray-800 p-8 text-center">
            <h2 class="text-xl font-semibold">This course has no videos yet</h2>
            <p class="mt-2 text-sm text-gray-600 dark:text-gray-300">You can still browse the course files.</p>
          </div>
          <VideoInfo v-if="currentVideo"
            :video="currentVideo" :lesson-title="currentLesson?.title"
            :is-completed="!!completedVideos[currentVideoId]"
            :progress-percentage="Math.round(videoProgress[currentVideoId] || 0)"
            :has-previous="position > 0" :has-next="position >= 0 && position < totalVideos - 1"
            @previous="stepVideo(-1)" @next="stepVideo(1)"
          />
        </section>

        <aside v-if="course.id" aria-label="Course content"
          class="min-w-0 overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
          <div class="p-4">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-lg font-semibold">Course content</h2>
              <button type="button" aria-label="View Course Files" @click="openFilesModal"
                class="inline-flex items-center gap-1.5 text-sm font-medium text-primary-700 dark:text-primary-300 hover:underline min-h-9">
                <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h18" />
                </svg>
                Files
              </button>
            </div>
            <div v-if="totalVideos && progressHydrated" class="mt-2 mb-4">
              <div class="flex justify-between gap-2 mb-2 tabular-nums text-sm text-gray-600 dark:text-gray-300">
                <span>{{ completedVideosCount }} of {{ totalVideos }} videos complete</span>
                <span class="font-semibold">{{ Math.round(courseCompletionPercentage) }}%</span>
              </div>
              <div class="h-1.5 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                <div class="h-full bg-emerald-500" :style="{ width: courseCompletionPercentage + '%' }"></div>
              </div>
            </div>
            <input v-if="totalVideos" v-model="lessonSearchQuery" type="search" placeholder="Search lessons..."
              data-testid="lesson-search-input" aria-label="Search lessons in this course"
              class="w-full rounded-lg px-3 py-2 text-sm bg-gray-50 dark:bg-gray-900 border border-gray-300 dark:border-gray-600 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:ring-primary-500 focus:border-primary-500" />
          </div>

          <div ref="lessonList" :class="!widePlayer ? 'lg:max-h-[max(18rem,calc(100dvh-18rem))] lg:overflow-y-auto' : ''">
            <div v-if="isLessonSearchActive && filteredLessons.length === 0" data-testid="lesson-search-empty"
              role="status" class="px-4 pb-5 text-sm [overflow-wrap:anywhere]">
              No lessons match “{{ lessonSearchQuery }}”.
              <button class="font-semibold underline" @click="lessonSearchQuery = ''">Clear search</button>
            </div>
            <div v-for="lesson in filteredLessons" :key="lesson.id" class="border-t dark:border-gray-700">
              <h3>
                <button type="button"
                  class="w-full px-4 py-3.5 flex gap-2 items-center text-left hover:bg-gray-50 dark:hover:bg-gray-700 focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-primary-500"
                  :data-testid="`lesson-toggle-${lesson.id}`" :aria-expanded="!!expandedLessons[lesson.id] || isLessonSearchActive"
                  :disabled="isLessonSearchActive" @click="toggleLesson(lesson.id)">
                  <span class="flex-1 text-[15px] font-semibold [overflow-wrap:anywhere]" v-html="highlightMatch(lesson.title)"></span>
                  <span class="text-xs tabular-nums text-gray-600 dark:text-gray-400">{{ lesson.videos.length }} {{ lesson.videos.length === 1 ? 'video' : 'videos' }}</span>
                  <svg v-if="!isLessonSearchActive" class="size-4 shrink-0" :class="{ 'rotate-180': expandedLessons[lesson.id] }"
                    fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
              </h3>
              <div v-if="expandedLessons[lesson.id] || isLessonSearchActive">
                <div v-for="(video, index) in lesson.videos" :key="getVideoId(lesson,index)"
                  class="flex items-center pr-2 text-sm"
                  :class="currentVideoId === getVideoId(lesson,index) ? 'bg-primary-50 text-primary-800 dark:bg-primary-900/60 dark:text-primary-100' : 'hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300'">
                  <button type="button" :data-testid="`lesson-video-${lesson.id}-${index}`"
                    :aria-current="currentVideoId === getVideoId(lesson,index) ? 'true' : undefined"
                    class="flex min-w-0 flex-1 items-center gap-2.5 py-3.5 pl-4 pr-1 text-left aria-current:font-medium focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500"
                    @click="playVideo(lesson, video, index)">
                    <svg class="size-4 shrink-0" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <path v-if="currentVideoId === getVideoId(lesson,index)" d="M4 3a1 1 0 0 1 1.52-.85l11 7a1 1 0 0 1 0 1.7l-11 7A1 1 0 0 1 4 17Z" fill="currentColor" class="text-primary-600 dark:text-primary-300"/>
                      <path v-else-if="completedVideos[getVideoId(lesson,index)]" d="m3 10 5 5 9-10" stroke="currentColor" stroke-width="2" class="text-emerald-600 dark:text-emerald-400"/>
                      <circle v-else cx="10" cy="10" r="7" stroke="currentColor" class="text-gray-500 dark:text-gray-400" stroke-width="1.5"/>
                    </svg>
                    <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <span v-html="highlightMatch(video.title)"></span>
                      <span v-if="videoProgress[getVideoId(lesson,index)] && !completedVideos[getVideoId(lesson,index)]"
                        class="block text-xs mt-1 tabular-nums">{{ Math.round(videoProgress[getVideoId(lesson,index)]) }}% watched</span>
                    </span>
                  </button>
                  <VideoControlButtons v-if="progressHydrated" :title="video.title"
                    :is-completed="!!completedVideos[getVideoId(lesson,index)]"
                    :show-reset-button="!!videoProgress[getVideoId(lesson,index)]"
                    @toggle-completion="toggleVideoCompletionById(getVideoId(lesson,index))"
                    @reset-progress="resetVideoProgressById(getVideoId(lesson,index))"
                  />
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </main>

    <!-- Course-completion toast: surfaces once per page-mount when the
         percentage transitions to 100. Read-only and archival on purpose
         (research is clear that confetti / streaks read as patronizing to
         the kind of user who self-hosts a learning library); the message
         is the fact, the dismiss button is the only interaction. -->
    <div
      v-if="showCompletionToast"
      role="status"
      aria-live="polite"
      data-testid="course-completion-toast"
      class="fixed bottom-4 right-4 z-50 max-w-sm bg-gray-900 text-white border border-green-500/60 rounded-lg shadow-xl p-4 flex items-start gap-3"
    >
      <div class="shrink-0 w-8 h-8 rounded-full bg-green-500/20 flex items-center justify-center text-green-400">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" />
        </svg>
      </div>
      <div class="flex-1 text-sm">
        <p class="font-semibold">Course complete</p>
        <p class="text-gray-300 mt-0.5">{{ completedVideosCount }} / {{ totalVideos }} videos watched.</p>
      </div>
      <button
        type="button"
        class="text-gray-400 hover:text-white"
        aria-label="Dismiss"
        data-testid="course-completion-dismiss"
        @click="dismissCompletionToast"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <CourseFilesModal
      v-if="showFilesModal"
      :course-id="course.id"
      :course-title="course.title"
      @close="closeFilesModal"
    />

  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, computed, watch, nextTick } from 'vue';
import { useRoute } from 'vue-router';
import { useSession } from '~/composables/useSession';
import { useAccountActions } from '~/composables/useAccountActions';
import CourseFilesModal from '~/components/CourseFilesModal.vue';
import CourseHeader from '../../components/course/CourseHeader.vue';
import VideoPlayer from '../../components/video/VideoPlayer.vue';
import VideoInfo from '../../components/video/VideoInfo.vue';
import { getVideoId } from '~/utils/videoIdentity.js';
import { createProgressSync } from '~/utils/progressSync.js';
import { openProgressRecovery } from '~/utils/browserRecovery.js';
import { pickNextNotCompleted } from '~/utils/smartOpen.js';
import VideoControlButtons from '../../components/video/VideoControlButtons.vue';
import UserManagement from '../../components/UserManagement.vue';
import AdminPanel from '../../components/AdminPanel.vue';
import ConfirmationModal from '../../components/ui/ConfirmationModal.vue';
import RescanConfirmModal from '../../components/RescanConfirmModal.vue';

// Apply auth middleware
definePageMeta({
  middleware: ['auth']
});

const route = useRoute();

// Get user from session composable
const { logout, userId } = useSession();

// Flush any throttled / pending progress save BEFORE the session tears down.
// useSession.logout() clears userId synchronously, after which a trailing
// edge save would skip its own userId guard and silently drop up to
// SAVE_INTERVAL_MS of progress. Same hazard for onBeforeUnmount (which
// runs after logout has already cleared the session).
async function handleLogout() {
  // Await the in-flight save — without this, the POST is still in flight
  // when useSession.logout() clears the auth cookie, and the server rejects
  // the late write under requireSelfOrAdmin.
  if (await flushProgressSave() === false) return;
  await logout();
}

// Shared account / rescan machinery (header user object, delete-account
// flow, rescan POST and the user-menu modal visibility refs). The user-menu
// in the header (UserProfile) emits `manage` / `admin` / `rescan` / `delete`.
const {
  userObject,
  showUserManagement,
  showAdminPanel,
  showDeleteConfirm,
  isDeleting,
  showRescanConfirm,
  preserveMetadata,
  deleteAccount,
  confirmRescan
} = useAccountActions();

// State
const course = ref({
  title: '',
  lessons: []
});
const isFavorite = ref(false);
const expandedLessons = ref({});
const lessonSearchQuery = ref('');
const currentLesson = ref(null);
const currentVideo = ref(null);
const currentVideoId = ref(null);
const currentVideoIndex = ref(-1);
const completedVideos = ref({});
const videoProgress = ref({});
const videoPlayer = ref(null);
const currentTimeForPlayer = ref(0);
const widePlayer = ref(false);
const resetDialog = ref(null);
const lessonList = ref(null);
const showFilesModal = ref(false);
// Smart-open must wait until BOTH the course payload AND the user-progress
// fetch have settled, otherwise we would pick the first video with empty
// progress and the early-exit-on-currentVideo guard prevents the later
// progress-loaded trigger from correcting it.
const progressReady = ref(false);
const progressHydrated = ref(false);
const progressLoadError = ref('');
const courseLoadError = ref('');
const saveState = ref('saved');
const localSaveWarning = ref(false);
let progressSync = null;
let pageDisposed = false;
function applySavedData(stored) {
  completedVideos.value = stored.completed || {};
  videoProgress.value = stored.progress || {};
  isFavorite.value = stored.favorite || false;
}
function setupProgressSync() {
  const owner = userId.value;
  const courseId = course.value.id;
  const { storage, tabId, storageUnavailable } = openProgressRecovery(window);
  localSaveWarning.value = storageUnavailable;
  progressSync?.dispose();
  progressSync = createProgressSync({
    key: 'sg-progress:' + owner + ':' + courseId + ':' + tabId,
    recoveryPrefix: 'sg-progress:' + owner + ':' + courseId + ':',
    storage,
    read: async () => {
      const state = await $fetch('/api/user-progress/' + owner, {timeout:30000});
      return {data:state.progress?.[courseId] || {},revision:state.revisions?.[courseId] || 0};
    },
    write: (data,revision,options) => {
      const body = {courseId,data,revision};
      const keepalive = !!options.keepalive && new TextEncoder().encode(JSON.stringify(body)).length < 60000;
      return $fetch('/api/user-progress/' + owner, {method:'POST',body,keepalive,timeout:30000});
    },
    onState: state => { if (state === 'storage-error') localSaveWarning.value = true; else saveState.value = state; },
    onData: data => { if (!pageDisposed) applySavedData(data); }
  });
}
// Scoped one-shot flag: when set to a videoId, the next handleVideoLoaded
// for THAT video id forces seek to 0, bypassing any saved partial progress.
// Holding the flag against a specific videoId (instead of a global boolean)
// matters for the same-src "Start from beginning" rewind case: no
// loadedmetadata fires there, so a global flag would persist and force the
// user's NEXT video selection to start at 0 too — wiping its saved resume.
const forceFromZeroFor = ref(null);
// Gate that suppresses updateProgress writes between a click on a new
// video (in playVideo) and the matching loadedmetadata for that video
// (handleVideoLoaded). Without this gate, a stray timeupdate event during
// the transition window — when currentVideoId already points at the new
// video but the <video> element still has the previous src loaded (or is
// being reset by .load()) — calls updateProgress with currentTime=0/duration
// of the wrong asset, writes 0 to videoProgress[currentVideoId], and
// saveProgress persists that 0 to the backend. Subsequent handleVideoLoaded
// then reads 0 and seeks to 0, so the user sees the video restart from
// scratch and their saved position is gone.
const transitioning = ref(false);
// The src URL the most recent playVideo asked the player to load. Used by
// handleVideoLoaded to reject a stale loadedmetadata event from a previous
// load() that the user has since superseded by clicking another video — if
// we acted on it we'd clear the gate and apply seek math against the wrong
// element duration.
const expectedSrc = ref(null);

async function loadUserProgress() {
  if (!userId.value) {
    progressReady.value = true;
    return;
  }
  progressLoadError.value = '';
  try {
    const progressData = await $fetch(`/api/user-progress/${userId.value}`);
    const stored = progressData?.progress?.[course.value.id] || {};
    if (pageDisposed) return;
    setupProgressSync();
    progressSync.hydrate(stored, progressData.revisions?.[course.value.id] || 0);
    progressHydrated.value = true;
    if (progressSync.hasPending()) progressSync.flush();
  } catch (err) {
    progressHydrated.value = false;
    progressLoadError.value = 'Saved progress is temporarily unavailable.';
    console.error('Error loading user progress:', err);
  } finally {
    progressReady.value = true;
  }
}

async function retryProgressLoad() {
  videoPlayer.value?.pause();
  progressReady.value = false;
  await loadUserProgress();
  if (progressHydrated.value && currentVideo.value) {
    handleVideoLoaded();
    videoPlayer.value?.setCurrentTime(currentTimeForPlayer.value);
  }
}

async function loadCourse() {
  courseLoadError.value = '';
  progressReady.value = false;
  try {
    const data = await $fetch(`/api/courses/${route.params.id}`);
    course.value = data;
    expandedLessons.value = {};

    if (course.value.lessons?.length) {
      expandedLessons.value[course.value.lessons[0].id] = true;
    }

    await loadUserProgress();
  } catch (error) {
    courseLoadError.value = 'Could not load this course.';
    progressHydrated.value = false;
    progressReady.value = true;
    console.error('Error loading course:', error);
  }
}

// Fetch course data and user progress
onMounted(async () => {
  // Register the pagehide listener up-front, BEFORE the awaited fetches.
  // If the user navigates away while those promises are still pending, the
  // component unmounts immediately and onBeforeUnmount runs — registering
  // here later would leak a listener that fires on a future unload and saves
  // stale state, possibly under a different user.
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', saveProgressOnHide);
  }

  await loadCourse();
});

onBeforeUnmount(() => {
  pageDisposed = true;
  if (trailingSaveTimer) {
    clearTimeout(trailingSaveTimer);
    trailingSaveTimer = null;
  }
  if (completionToastTimer) {
    clearTimeout(completionToastTimer);
    completionToastTimer = null;
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('pagehide', saveProgressOnHide);
  }
  // Final flush in case the user navigates within the SPA (no pagehide fires).
  if (progressHydrated.value && userId.value && course.value?.id) {
    saveProgress();
  }
  progressSync?.dispose();
});

// Watch for course data to load and select the first video. The watcher
// fires when EITHER the course or the progressReady signal flips, but the
// body bails until BOTH are present so we never pick with stale empty progress.
watch([course, progressReady], () => {
  const newCourseData = course.value;
  if (!newCourseData?.lessons?.length) return;
  if (!progressReady.value) return;
  // Collapse all lessons (matches the previous "expand only one" UX)
  Object.keys(expandedLessons.value).forEach((id) => {
    expandedLessons.value[id] = false;
  });

  // If a video is already selected (e.g. the user clicked one), don't override.
  if (currentVideo.value) return;

  const pick = pickNextNotCompleted(newCourseData.lessons, {
    completed: completedVideos.value,
    progress: videoProgress.value,
  });
  if (!pick) return;

  const lesson = newCourseData.lessons.find((l) => l.id === pick.lessonId);
  if (!lesson) return;
  const video = lesson.videos[pick.videoIndex];
  if (!video) return;

  expandedLessons.value[lesson.id] = true;
  currentLesson.value = lesson;
  currentVideo.value = video;
  currentVideoIndex.value = pick.videoIndex;
  currentVideoId.value = getVideoId(lesson,pick.videoIndex);
  // Initial seek time is computed once duration is known, in handleVideoLoaded.
  currentTimeForPlayer.value = 0;
}, { immediate: true });

// Computed values
const currentVideoUrl = computed(() => {
  if (!currentLesson.value || !currentVideo.value) return '';

  // Use the API endpoint for video content
  // Make sure to properly encode the path components
  const courseId = encodeURIComponent(route.params.id);
  const lessonFolder = currentLesson.value.folder ? encodeURIComponent(currentLesson.value.folder) : '';
  const videoFile = encodeURIComponent(currentVideo.value.file);

  const lessonPath = lessonFolder ? `/${lessonFolder}` : '';
  return `/api/content/${courseId}${lessonPath}/${videoFile}`;
});

const subtitleSrc = computed(() => {
  if (!currentVideo.value || !currentLesson.value) return '';
  if (!currentVideo.value.subtitle) return '';
  // PR-A's server emits the .vtt filename in `subtitle` (it converts the
  // sibling .srt on demand). We just URL-encode it and return the full
  // /api/content/... path.
  const courseId = encodeURIComponent(route.params.id);
  const lessonFolder = currentLesson.value.folder
    ? encodeURIComponent(currentLesson.value.folder)
    : '';
  const subtitleFilename = String(currentVideo.value.subtitle);
  const lessonPath = lessonFolder ? `/${lessonFolder}` : '';
  return `/api/content/${courseId}${lessonPath}/${encodeURIComponent(subtitleFilename)}`;
});

const playlist = computed(() => course.value.lessons.flatMap(lesson =>
  lesson.videos.map((video, index) => ({ lesson, video, index, id: getVideoId(lesson, index) }))
));
const totalVideos = computed(() => playlist.value.length);
const position = computed(() => playlist.value.findIndex(item => item.id === currentVideoId.value));

// Keep the active row visible within the desktop list without scrolling the
// whole page away from the video on a small screen.
watch([currentVideoId, widePlayer], async () => {
  await nextTick();
  const list = lessonList.value;
  const row = list?.querySelector('[aria-current="true"]');
  if (!row || list.scrollHeight <= list.clientHeight) return;
  const offset = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
  if (offset < 0 || offset + row.offsetHeight > list.clientHeight) {
    list.scrollTop += offset - list.clientHeight / 2;
  }
});

const completedVideosCount = computed(() => {
  let count = 0;
  for (const lesson of course.value.lessons) {
    lesson.videos.forEach((video, index) => {
      if (completedVideos.value[getVideoId(lesson,index)]) count++;
    });
  }
  return count;
});

const courseCompletionPercentage = computed(() => {
  if (totalVideos.value === 0) return 0;
  return (completedVideosCount.value / totalVideos.value) * 100;
});

// Course-completion celebration: a single dismissible toast that appears
// the first time the percentage TRANSITIONS to 100 within this page-load.
// Reopening a finished course shouldn't refire the toast, so the watcher
// only triggers on a < 100 → === 100 edge, and we mark "shown" once it has
// fired this mount. Auto-dismisses after 8s.
const showCompletionToast = ref(false);
const completionToastShown = ref(false);
let completionToastTimer = null;

watch(courseCompletionPercentage, (newVal, oldVal) => {
  if (completionToastShown.value) return;
  if (totalVideos.value === 0) return;
  // Wait for the smart-open progress fetch to settle before reacting; the
  // initial render briefly sees newVal === 0 against oldVal === undefined,
  // so the strict edge guard below is what keeps us quiet on mount when
  // the user is already at 100 from a previous session.
  if (!progressReady.value) return;
  if (Number.isFinite(oldVal) && oldVal < 100 && newVal >= 100) {
    showCompletionToast.value = true;
    completionToastShown.value = true;
    if (completionToastTimer) clearTimeout(completionToastTimer);
    completionToastTimer = setTimeout(() => {
      showCompletionToast.value = false;
      completionToastTimer = null;
    }, 8000);
  }
});

function dismissCompletionToast() {
  showCompletionToast.value = false;
  if (completionToastTimer) {
    clearTimeout(completionToastTimer);
    completionToastTimer = null;
  }
}

// Lesson search filter — matches lesson titles AND video titles inside each
// lesson, case-insensitive. When a query is active, every lesson with at
// least one match is shown with all of its videos visible (the per-video
// `q in title` filter would split lessons into "matched titles" and "matched
// videos" buckets and confuse the eye); the search is a "where in this
// course is X" tool, not a precise sieve.
const isLessonSearchActive = computed(() => !!lessonSearchQuery.value.trim());
const filteredLessons = computed(() => {
  const lessons = course.value.lessons || [];
  if (!isLessonSearchActive.value) return lessons;
  const q = lessonSearchQuery.value.trim().toLowerCase();
  return lessons.filter((lesson) => {
    if ((lesson.title || '').toLowerCase().includes(q)) return true;
    return (lesson.videos || []).some((v) => (v.title || '').toLowerCase().includes(q));
  });
});

// Highlight helper for v-html. Escapes HTML first so any user-typed query
// (or course-author title) can't inject markup, then wraps every literal
// occurrence of the query in <mark>. Returning escaped-but-unwrapped text
// when there's no query keeps the v-html call safe in both states.
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
function highlightMatch(text) {
  const safe = escapeHtml(text);
  const q = lessonSearchQuery.value.trim();
  if (!q) return safe;
  const safeQ = escapeHtml(q).replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
  return safe.replace(
    new RegExp(`(${safeQ})`, 'ig'),
    '<mark class="bg-yellow-200 dark:bg-yellow-600 text-gray-900 dark:text-white rounded px-0.5">$1</mark>'
  );
}

// Methods
function toggleLesson(lessonId) {
  // Search forces every matching lesson open, so accordion clicks are a
  // no-op while a query is active — collapsing here would just be re-expanded
  // by the v-if and look broken.
  if (isLessonSearchActive.value) return;

  // Check if the lesson is already expanded
  const isCurrentlyExpanded = expandedLessons.value[lessonId];

  if (isCurrentlyExpanded) {
    // If it's already expanded, just collapse it
    expandedLessons.value[lessonId] = false;
  } else {
    // If expanding a new lesson, first close all other expanded lessons
    for (const id in expandedLessons.value) {
      expandedLessons.value[id] = false;
    }
    // Then expand only the clicked lesson
    expandedLessons.value[lessonId] = true;
  }
}

function playVideo(lesson, video, videoIndex, autoPlay = true) {
  // Store previous video info to check if we're changing videos
  const previousVideoId = currentVideoId.value;
  // Snapshot the URL BEFORE we mutate the refs that drive the computed.
  const previousVideoUrl = currentVideoUrl.value;

  // Update current video information
  currentLesson.value = lesson;
  currentVideo.value = video;
  currentVideoIndex.value = videoIndex;
  currentVideoId.value = getVideoId(lesson,videoIndex);

  // Only reset and play if we're changing videos
  if (previousVideoId !== currentVideoId.value) {
    // Switching videos invalidates any pending "rewind to 0 if loadedmetadata
    // fires" override that startFromBeginning may have stamped — otherwise a
    // later click-back to that video would honor a stale token and clobber
    // the newer saved resume.
    forceFromZeroFor.value = null;
    const newVideoUrl = currentVideoUrl.value;
    // Reset the seek prop to 0 BEFORE the new src loads. handleVideoLoaded
    // will recompute the actual seek (from saved progress) once duration is
    // known and reassign currentTimeForPlayer. Without this reset, two videos
    // whose computed seek targets happen to coincide (or the previous video's
    // seek value being reused) would leave currentTimeForPlayer unchanged —
    // VideoPlayer's currentTime watcher only fires on value change, so the
    // freshly-loaded element would never seek and the user would see the
    // video start from 0 instead of resuming.
    currentTimeForPlayer.value = 0;
    if (newVideoUrl !== previousVideoUrl) {
      // Real src change incoming — VideoPlayer's src watcher will pause()
      // and load(). Suppress updateProgress and markAsCompleted until
      // handleVideoLoaded confirms the new src is loaded; stamp expectedSrc
      // so handleVideoLoaded ignores stale loadedmetadata events from a
      // load() the user has since superseded.
      transitioning.value = true;
      expectedSrc.value = newVideoUrl;
    } else {
      // Same media URL: VideoPlayer's src watcher bails (newSrc === oldSrc),
      // no load() fires, and no loadedmetadata follows. Arming the gate here
      // would leave it stuck forever and permanently disable progress
      // tracking. Apply the seek synchronously instead — the element is
      // already loaded so duration is valid and handleVideoLoaded will run
      // its normal saved-progress flow against the new currentVideoId.
      handleVideoLoaded();
      // currentTimeForPlayer was set to 0 above and handleVideoLoaded may
      // have set it back to the same value the prop already had (common
      // when the new video has no saved progress, or its computed target
      // coincides with the previous prop value). Vue coalesces same-tick
      // writes and only fires the watcher on a value change vs. the
      // previously-flushed value, so the parent's seek pipeline can no-op
      // — leaving the reused element at the previous video's playback
      // position. Force the seek out-of-band to make this branch robust.
      if (typeof videoPlayer.value.setCurrentTime === 'function') {
        videoPlayer.value.setCurrentTime(currentTimeForPlayer.value);
      }
    }
    // Vue has patched the keyed source and the player has called load()
    // by the next tick. A newer selection or navigation cancels this play.
    const selected = currentVideoId.value;
    if (autoPlay) nextTick(() => {
      if (!pageDisposed && currentVideoId.value === selected) videoPlayer.value?.play();
    });
  } else if (autoPlay) {
    videoPlayer.value?.play();
  }
}

// 90% is the canonical "treat as watched" threshold (Plex / industry standard).
// Lets users skip credits / outros without leaving the lesson stuck at "in
// progress" forever; the `ended` event still fires markAsCompleted for the
// users who watch all the way through.
const COMPLETION_THRESHOLD_PCT = 90;

function updateProgress() {
  if (!videoPlayer.value || !currentVideoId.value) return;
  // Don't write progress while the player is mid-transition between videos
  // — currentVideoId already points at the new video but the <video>
  // element may still be on the previous src or in a load() reset.
  if (transitioning.value) return;
  const currentTime = videoPlayer.value.getCurrentTime();
  const duration = videoPlayer.value.getDuration();
  // Guard against NaN/0 duration leaking into a NaN progress write.
  if (!Number.isFinite(duration) || duration <= 0) return;
  const progress = (currentTime / duration) * 100;
  videoProgress.value[currentVideoId.value] = progress;

  // Auto-complete at the 90% threshold so a missed last 10s doesn't leave
  // the lesson "in progress" forever. Guarded so it runs once per video.
  if (
    progress >= COMPLETION_THRESHOLD_PCT &&
    !completedVideos.value[currentVideoId.value]
  ) {
    completedVideos.value[currentVideoId.value] = true;
    flushProgressSave();
    return;
  }

  scheduleProgressSave();
}

// Video progress handling is done via loadedmetadata event in the template

function handleVideoLoaded() {
  if (!videoPlayer.value || !currentVideoId.value) return;
  // Reject stale loadedmetadata events: if expectedSrc was set by a more
  // recent playVideo and the element's currentSrc is something else, this
  // event is from a load() the user has since superseded. Acting on it
  // would clear the gate and apply seek math against the wrong duration.
  if (expectedSrc.value && typeof videoPlayer.value.getCurrentSrc === 'function') {
    const loadedSrc = videoPlayer.value.getCurrentSrc() || '';
    if (loadedSrc && !loadedSrc.endsWith(expectedSrc.value)) return;
  }
  const duration = videoPlayer.value.getDuration();
  if (!Number.isFinite(duration) || duration <= 0) return;
  // Duration is now valid for the loaded src — reopen the updateProgress
  // gate so playback writes start landing on the new video, and clear the
  // src expectation now that this load is settled.
  transitioning.value = false;
  expectedSrc.value = null;
  // One-shot override from "Start from beginning": the caller wants 0
  // regardless of saved progress, but ONLY for the video they targeted.
  if (forceFromZeroFor.value === currentVideoId.value) {
    currentTimeForPlayer.value = 0;
    forceFromZeroFor.value = null;
    return;
  }
  // Resume from saved position regardless of whether the video was previously
  // marked completed — re-watching a finished lesson should pick up where the
  // user left off, not snap to zero. The "Start from beginning" button stays
  // available for an explicit rewind.
  const savedProgress = videoProgress.value[currentVideoId.value] || 0;
  if (savedProgress > 0 && savedProgress < 100) {
    currentTimeForPlayer.value = (savedProgress / 100) * duration;
  } else {
    currentTimeForPlayer.value = 0;
  }
}

function markAsCompleted() {
  if (!currentVideoId.value) return;
  // A stale `ended` event fired during a video transition (the user
  // clicked another row before the previous video's ended event drained
  // from the queue) would otherwise mark the newly-selected video as
  // completed and auto-advance past it. Same gate as updateProgress.
  if (transitioning.value) return;
  completedVideos.value[currentVideoId.value] = true;
  saveProgress();
  stepVideo(1);
}

// New function to mark the entire course as completed
function markCourseCompleted() {
  // Mark all videos as completed
  for (const lesson of course.value.lessons) {
    lesson.videos.forEach((video, index) => {
      completedVideos.value[getVideoId(lesson,index)] = true;
    });
  }

  // Save progress to database
  saveProgress();
}

// New function to reset course progress
function resetCourseProgress() {
  resetDialog.value.close();
  videoPlayer.value?.pause();
  startFromBeginning();
  // Reset completed videos and video progress
  completedVideos.value = {};
  videoProgress.value = {};
  
  // Save progress to database
  saveProgress();
}

// New function to toggle video completion by ID
function toggleVideoCompletionById(videoId) {
  completedVideos.value[videoId] = !completedVideos.value[videoId];
  
  // Save progress to database
  saveProgress();
}

// New function to reset video progress by ID
function resetVideoProgressById(videoId) {
  if (currentVideoId.value === videoId) startFromBeginning();
  videoProgress.value[videoId] = 0;
  
  // Save progress to database
  saveProgress();
}

// Throttled progress persistence. The player previously POSTed on every
// timeupdate (~4× / sec) which wasted bandwidth and produced races. We now
// keep the in-memory progress map up-to-date in real time but persist at
// most once per SAVE_INTERVAL_MS, with an immediate flush on
// pause / seeked / ended / 90% completion / page hide so the worst-case
// progress loss on a crash is one window's worth of playback.
const SAVE_INTERVAL_MS = 5000;
let lastProgressSaveAt = 0;
let trailingSaveTimer = null;

function buildProgressBody() {
  return {
    courseId: course.value.id,
    data: {
      completed: completedVideos.value,
      progress: videoProgress.value,
      favorite: isFavorite.value,
      lastViewed: {
        videoId: currentVideoId.value,
        lessonId: currentLesson.value?.id,
        videoIndex: currentLesson.value ? currentVideoIndex.value : undefined
      }
    }
  };
}

// Leading + trailing throttle: first call within a quiet window writes
// immediately, subsequent calls in the same window are coalesced and the
// trailing edge fires SAVE_INTERVAL_MS after the leading save.
function scheduleProgressSave() {
  if (!progressHydrated.value || !userId.value || !course.value?.id) return;
  const now = Date.now();
  const elapsed = now - lastProgressSaveAt;
  if (elapsed >= SAVE_INTERVAL_MS) {
    lastProgressSaveAt = now;
    if (trailingSaveTimer) {
      clearTimeout(trailingSaveTimer);
      trailingSaveTimer = null;
    }
    saveProgress();
    return;
  }
  progressSync?.stage(buildProgressBody().data);
  if (trailingSaveTimer) return;
  trailingSaveTimer = setTimeout(() => {
    lastProgressSaveAt = Date.now();
    trailingSaveTimer = null;
    saveProgress();
  }, SAVE_INTERVAL_MS - elapsed);
}

// Returns the in-flight save promise so callers (logout, in particular)
// can await the persisted write before the session is torn down.
function flushProgressSave() {
  if (!progressHydrated.value || !userId.value || !course.value?.id) return Promise.resolve();
  if (trailingSaveTimer) {
    clearTimeout(trailingSaveTimer);
    trailingSaveTimer = null;
  }
  lastProgressSaveAt = Date.now();
  return saveProgress();
}

// Immediate write. Used directly by completion / favorite / reset handlers
// where the user expects their action to land before a possible reload.
async function saveProgress(options = {}) {
  if (!progressHydrated.value || !userId.value || !course.value?.id) return true;
  progressSync?.stage(buildProgressBody().data);
  return progressSync?.flush(options);
}

function saveProgressOnHide() {
  if (trailingSaveTimer) { clearTimeout(trailingSaveTimer); trailingSaveTimer = null; }
  // Stage synchronously to local recovery storage, then use the same serialized
  // CAS writer with keepalive. Never send an unversioned competing beacon.
  saveProgress({keepalive:true});
  progressSync?.release();
}

function startFromBeginning() {
  // Rewind the CURRENT video to 0. Same src → no reload, no loadedmetadata,
  // so handleVideoLoaded won't re-apply saved progress on its own. Scope
  // the forceFromZero token to THIS videoId — that way, if a loadedmetadata
  // happens to fire for this video, it will honor the rewind, but if the
  // user clicks a different video before that, the new video's saved resume
  // is not affected.
  if (!videoPlayer.value || !currentVideoId.value) return;
  forceFromZeroFor.value = currentVideoId.value;
  currentTimeForPlayer.value = 0;
  if (typeof videoPlayer.value.setCurrentTime === 'function') {
    videoPlayer.value.setCurrentTime(0);
  }
}

function stepVideo(delta) {
  if (position.value < 0) return;
  const next = playlist.value[position.value + delta];
  if (!next) return;
  if (next.lesson.id !== currentLesson.value?.id || !expandedLessons.value[next.lesson.id]) {
    expandedLessons.value = { [next.lesson.id]: true };
  }
  playVideo(next.lesson, next.video, next.index);
}

function toggleFavorite() {
  // Toggle favorite state
  isFavorite.value = !isFavorite.value;

  // Save to database
  saveProgress();
}

const openFilesModal = () => {
  showFilesModal.value = true;
};

const closeFilesModal = () => {
  showFilesModal.value = false;
};
</script>
