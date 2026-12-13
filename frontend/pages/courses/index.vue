<template>
  <div class="min-h-screen bg-gray-50 dark:bg-gray-900">
    <header class="bg-white dark:bg-gray-800 border-b dark:border-gray-700">
      <div class="max-w-7xl mx-auto py-3.5 px-4 sm:px-6 lg:px-8 flex justify-between items-center">
        <NuxtLink to="/courses" class="flex min-w-0 items-center mr-3 hover:opacity-80 transition-opacity" :aria-label="`${branding.name} home`">
          <img :src="'/api/logo'" :alt="`${branding.name} Logo`" class="w-9 h-9 mr-2 rounded-lg" />
          <h1 class="truncate text-xl sm:text-2xl font-bold tracking-tight text-gray-900 dark:text-white">{{ branding.name }}</h1>
        </NuxtLink>
        <div class="flex shrink-0 items-center gap-2 sm:gap-4">
          <UserProfile
            :user="userObject"
            @logout="logout"
            @delete="showDeleteConfirm = true"
            @rescan="startRescan"
            @manage="showUserManagement = true"
            @admin="showAdminPanel = true"
          />
          <ThemeToggle />
        </div>
      </div>
    </header>

    <!-- Delete account confirmation modal -->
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

    <!-- Admin Panel Modal (admin-only entry, server enforces authz) -->
    <AdminPanel
      v-if="showAdminPanel"
      :show="showAdminPanel"
      @close="showAdminPanel = false"
    />

    <!-- Rescan Confirmation Modal -->
    <RescanConfirmModal
      v-if="showRescanConfirm"
      v-model="preserveMetadata"
      :show="showRescanConfirm"
      @confirm="confirmRescan"
      @cancel="showRescanConfirm = false"
    />

    <!-- Saving overlay -->
    <div
      v-if="isSavingCourse"
      class="fixed inset-0 bg-black/50 z-[9999] flex justify-center items-center"
    >
      <div role="status" class="bg-white dark:bg-gray-800 p-5 rounded-lg shadow-lg">
        <p class="m-0">Saving course data...</p>
      </div>
    </div>

    <!-- Course Editor Modal -->
    <div
      v-if="showCourseEditor"
      class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 overflow-y-auto"
      @click.self="closeCourseEditor"
    >
      <div class="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-5xl w-full max-h-[90vh] overflow-y-auto">
        <div class="p-6">
          <div class="flex justify-between items-center mb-6">
            <h2 class="text-xl font-bold text-gray-900 dark:text-white">
              {{ currentCourse?.id ? 'Edit Course' : 'Create Course' }}
            </h2>
            <button
              aria-label="Close course editor"
              @click="closeCourseEditor"
              class="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
            >
              <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <CourseEditor
            :course="currentCourse"
            @save="saveCourse"
            @cancel="closeCourseEditor"
          />
        </div>
      </div>
    </div>

    <main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-10 pt-5 sm:pt-8">
      <div v-if="initialScan.inProgress && !scanStatusFailed" role="status" class="mb-5 text-sm text-gray-600 dark:text-gray-300">
        Scanning courses… {{ initialScan.processedCourses }} of {{ initialScan.totalCourses }}
        <progress v-if="initialScan.totalCourses" :max="initialScan.totalCourses" :value="initialScan.processedCourses"
          aria-label="Course scan" class="w-full h-1.5 accent-primary-600" />
      </div>
      <div v-if="scanStatusFailed" role="alert" class="mb-5 text-amber-800 dark:text-amber-200 text-sm">
        Could not check scan status.
        <button class="ml-1 font-semibold underline" @click="checkScanStatus">Retry</button>
      </div>
      <div v-else-if="initialScan.error" role="alert" class="mb-5 rounded-lg bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100 p-4 text-sm">
        The scan failed. Showing the last saved library.
        <button v-if="isAdmin" class="ml-1 font-semibold underline" @click="retryScan">Retry scan</button>
      </div>

      <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <h2 class="text-2xl sm:text-3xl font-bold tracking-tight">Course library</h2>
        <div class="grid grid-cols-2 sm:flex gap-2 sm:gap-3">
          <SearchBar v-model:search-query="searchQuery" class="col-span-2 min-w-0 sm:flex-1 lg:w-72" placeholder="Search courses..." />
          <CategoryFilterBar
            :categories="categories"
            :selected-category="selectedCategory"
            :category-counts="categoryCounts"
            @select-category="selectedCategory = $event"
          />
          <select data-testid="course-sort" v-model="sortMode" aria-label="Sort courses"
            class="min-w-0 rounded-lg border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 pl-3 pr-9 text-sm focus:ring-primary-500 focus:border-primary-500">
            <option value="title">Title (A–Z)</option>
            <option value="newest">Newest first</option>
          </select>
        </div>
      </div>

      <div class="mt-4 sm:mt-5 mb-5 sm:mb-6 flex justify-between items-center border-b dark:border-gray-700">
        <TabNavigation :tabs="tabs" :active-tab="activeTab" @select-tab="activeTab = $event" />
        <p class="sr-only sm:not-sr-only text-sm text-gray-600 dark:text-gray-400 tabular-nums" role="status">
          {{ loading ? 'Loading courses…' : courseLoadError ? '' : totalItems + (totalItems === 1 ? ' course' : ' courses') }}
        </p>
      </div>

      <div v-if="progressUnavailable && !courseLoadError" role="alert" class="mb-5 text-sm text-amber-800 dark:text-amber-200">
        Saved progress and favorites are unavailable.
        <button class="ml-1 font-semibold underline" @click="fetchCourses">Retry</button>
      </div>
      <div v-if="courseLoadError" role="alert" class="rounded-lg bg-red-50 dark:bg-red-950 p-4 text-sm text-red-900 dark:text-red-100">
        Could not load courses. Check the server connection and try again.
        <button type="button" data-testid="retry-course-list" class="ml-1 font-semibold underline" @click="fetchCourses">Retry</button>
      </div>
      <div v-else-if="courses.length" :aria-busy="loading" class="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
        <CourseCard v-for="course in courses" :key="course.id" :course="course" :progress-unavailable="progressUnavailable"
          :progress="course.percentage" :is-admin="isAdmin" @edit-course="editCourse" />
      </div>
      <div v-else-if="loading" class="py-12 text-center text-gray-600 dark:text-gray-300">Loading courses…</div>
      <div v-else-if="!initialScan.inProgress" class="text-center py-14">
        <h3 class="font-semibold text-lg">{{ emptyMessage }}</h3>
        <button v-if="hasFilters" class="mt-3 text-primary-700 dark:text-primary-300 font-semibold underline" @click="clearFilters">Clear filters</button>
        <button v-else-if="activeTab !== 'all'" class="mt-3 text-primary-700 dark:text-primary-300 font-semibold underline" @click="activeTab = 'all'">Browse all courses</button>
        <p v-else class="mt-2 text-sm text-gray-600 dark:text-gray-300">
          {{ isAdmin ? 'Add course folders to your content directory, then rescan the library.' : 'Ask your administrator to add course folders.' }}
          <button v-if="isAdmin" class="ml-1 font-semibold underline" @click="startRescan">Rescan library</button>
        </p>
      </div>

      <!-- Pagination Controls -->
      <div v-if="!courseLoadError && totalPages > 1" class="flex justify-center mt-8">
        <nav class="flex flex-wrap justify-center gap-1 sm:gap-2" aria-label="Pagination">
          <!-- Previous Page Button -->
          <button
            @click="changePage(currentPage - 1)"
            :disabled="currentPage === 1"
            class="px-2.5 py-2 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 disabled:opacity-50"
            :class="{ 'cursor-not-allowed': currentPage === 1 }"
          >
            <span class="sr-only">Previous</span>
            &laquo;
          </button>

          <!-- Page Numbers -->
          <template v-for="pageNum in pageNumbers" :key="pageNum">
            <button
              v-if="typeof pageNum === 'number'"
              :aria-current="pageNum === currentPage ? 'page' : undefined"
              @click="changePage(pageNum)"
              class="px-2.5 py-2 rounded border"
              :class="pageNum === currentPage
                ? 'border-primary-500 bg-primary-50 dark:bg-primary-900 text-primary-600 dark:text-primary-300 font-medium'
                : 'border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'"
            >
              {{ pageNum }}
            </button>

            <!-- Ellipsis -->
            <span
              v-else
              class="px-2 py-1 text-gray-500 dark:text-gray-400"
            >
              ...
            </span>
          </template>

          <!-- Next Page Button -->
          <button
            @click="changePage(currentPage + 1)"
            :disabled="currentPage === totalPages"
            class="px-2.5 py-2 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 disabled:opacity-50"
            :class="{ 'cursor-not-allowed': currentPage === totalPages }"
          >
            <span class="sr-only">Next</span>
            &raquo;
          </button>
        </nav>
      </div>
    </main>
  </div>
</template>

<script setup>
import { ref, computed, watch, onBeforeMount, onUnmounted, nextTick } from 'vue';
import ThemeToggle from '../../components/ThemeToggle.vue';
import UserProfile from '../../components/UserProfile.vue';
import UserManagement from '../../components/UserManagement.vue';
import AdminPanel from '../../components/AdminPanel.vue';
import RescanConfirmModal from '../../components/RescanConfirmModal.vue';
import CourseCard from '../../components/course/CourseCard.vue';
import CategoryFilterBar from '../../components/filters/CategoryFilterBar.vue';
import SearchBar from '../../components/ui/SearchBar.vue';
import TabNavigation from '../../components/ui/TabNavigation.vue';
import ConfirmationModal from '../../components/ui/ConfirmationModal.vue';
import { useRouter, useRoute } from 'vue-router';
import { useSession } from '~/composables/useSession';
import { useAccountActions } from '~/composables/useAccountActions';

const branding = useRuntimeConfig().public.branding;

// Apply auth middleware
definePageMeta({
  middleware: ['auth']
});

const router = useRouter();
const route = useRoute();
const { logout, isAdmin } = useSession();

// Shared account / rescan machinery (header user object, delete-account
// flow, rescan POST and the user-menu modal visibility refs).
const {
  userObject,
  showUserManagement,
  showAdminPanel,
  showDeleteConfirm,
  isDeleting,
  showRescanConfirm,
  preserveMetadata,
  deleteAccount,
  confirmRescan: runRescan
} = useAccountActions();

const tabs = [
  { id: 'all', name: 'All Courses' },
  { id: 'inProgress', name: 'In Progress' },
  { id: 'favorites', name: 'Favorites' },
  { id: 'completed', name: 'Completed' }
];
// Initialize from the URL before registering watchers so returning to a
// filtered page doesn't reset pagination or run a second search.
const searchQuery = ref(String(route.query.search || ''));
const selectedCategory = ref(String(route.query.category || 'all'));
const sortMode = ref(route.query.sort === 'newest' ? 'newest' : 'title');
const activeTab = ref(tabs.find(tab => tab.id === route.query.view)?.id || 'all');
const currentPage = ref(Math.max(1, parseInt(route.query.page, 10) || 1));
const courses = ref([]);
const totalItems = ref(0);
const totalPages = ref(0);
const categoryCounts = ref({});
const categories = computed(() => {
  const values = new Set(Object.keys(categoryCounts.value));
  values.add(selectedCategory.value);
  values.delete('all');
  return [...values].sort();
});
const loading = ref(true);
const courseLoadError = ref(false);
const progressUnavailable = ref(false);
const hasFilters = computed(() => selectedCategory.value !== 'all' || !!searchQuery.value.trim());
const emptyMessage = computed(() => hasFilters.value ? 'No courses match your filters' : ({
  all: 'Your library is empty',
  inProgress: 'Start a course to see it here',
  favorites: 'Star a course to save it here',
  completed: 'Finished courses will appear here'
})[activeTab.value]);

function clearFilters() {
  searchQuery.value = '';
  selectedCategory.value = 'all';
}

const pageNumbers = computed(() => {
  const last = totalPages.value;
  if (last <= 7) return Array.from({ length: last }, (_, index) => index + 1);
  const mid = Math.max(4, Math.min(last - 3, currentPage.value));
  return [1, mid === 4 ? 2 : 'left', mid - 1, mid, mid + 1, mid === last - 3 ? last - 1 : 'right', last];
});

let disposed = false;
let catalogController;
let searchTimer;

async function fetchCourses() {
  if (disposed) return;
  clearTimeout(searchTimer);
  catalogController?.abort();
  const controller = new AbortController();
  catalogController = controller;
  loading.value = true;
  courseLoadError.value = false;
  const query = {};
  if (currentPage.value > 1) query.page = String(currentPage.value);
  if (selectedCategory.value !== 'all') query.category = selectedCategory.value;
  if (searchQuery.value.trim()) query.search = searchQuery.value.trim();
  if (sortMode.value !== 'title') query.sort = sortMode.value;
  if (activeTab.value !== 'all') query.view = activeTab.value;
  try {
    const response = await $fetch('/api/courses', {
      query: { ...query, view: activeTab.value },
      signal: controller.signal
    });
    if (controller.signal.aborted) return;
    progressUnavailable.value = !!response.progressUnavailable;
    courses.value = response.items;
    totalItems.value = response.totalItems;
    totalPages.value = response.totalPages;
    currentPage.value = response.currentPage;
    categoryCounts.value = response.categoryCounts;
    if (response.currentPage > 1) query.page = String(response.currentPage);
    else delete query.page;
    if (router.resolve({ query }).fullPath !== route.fullPath) router.replace({ query });
  } catch (error) {
    if (controller.signal.aborted) return;
    courseLoadError.value = true;
    console.error('Failed to fetch courses:', error);
  } finally {
    if (!controller.signal.aborted) loading.value = false;
  }
}

function changePage(page) {
  currentPage.value = page;
  fetchCourses();
  window.scrollTo({ top: 0 });
}

watch([activeTab, selectedCategory, sortMode, searchQuery], (values, previous) => {
  currentPage.value = 1;
  clearTimeout(searchTimer);
  catalogController?.abort();
  const searchOnly = values.slice(0, 3).every((value, i) => value === previous[i]);
  if (searchOnly && searchQuery.value) {
    loading.value = true;
    searchTimer = setTimeout(fetchCourses, 250);
  } else fetchCourses();
});

// Course editor state
const showCourseEditor = ref(false);
const currentCourse = ref(null);
const isSavingCourse = ref(false);

// Edit course handler
const editCourse = async (course) => {
  try {
    // First set the editor state to open - do this before fetching data
    // to ensure Vue's reactivity system properly handles the component mounting
    currentCourse.value = { ...course }; // Use a copy of the course initially
    showCourseEditor.value = true;

    // Use nextTick to ensure the component is mounted before updating with fresh data
    await nextTick();

    // Now fetch the latest course data to ensure we have up-to-date information
    // including the most recent updated_at timestamp for cache busting
    currentCourse.value = await $fetch(`/api/courses/${course.id}?t=${Date.now()}`);
  } catch (error) {
    console.error('Error in editCourse:', error);
    // The initial copy is already set, so we don't need to do anything here
  }
};

// Close course editor
const closeCourseEditor = () => {
  showCourseEditor.value = false;
  currentCourse.value = null;
};

// Save course
const saveCourse = async (courseData, done) => {
  isSavingCourse.value = true;
  try {
    // Authorization rides on the session cookie; no header to set here.
    const response = await $fetch('/api/courses/edit', {
      method: 'POST',
      body: courseData
    });

    if (response.success) {
      closeCourseEditor();

      // Force fetch with fresh data
      await fetchCourses();
    } else {
      alert('Error saving course: ' + response.message);
    }
  } catch (error) {
    console.error('Error saving course:', error);
    alert('Error saving course: ' + (error.message || 'Unknown error'));
  } finally {
    isSavingCourse.value = false;
    done?.();
  }
};

// Keep a usable catalog during a scan. Only poll a visible tab while
// there's actually a scan in progress, and refresh once when it finishes.
const initialScan = ref({});
const scanStatusFailed = ref(false);
let scanTimer;
let scanController;
async function checkScanStatus() {
  clearTimeout(scanTimer);
  if (disposed || document.hidden || scanController) return;
  scanController = new AbortController();
  try {
    const status = await $fetch('/api/status/scan', { signal: scanController.signal });
    if (disposed) return;
    const wasRunning = initialScan.value.inProgress;
    scanStatusFailed.value = false;
    initialScan.value = status;
    if (status.inProgress && !document.hidden) {
      scanTimer = setTimeout(checkScanStatus, 1500);
    } else if (wasRunning && !status.inProgress) {
      fetchCourses();
    }
  } catch (error) {
    if (!disposed) scanStatusFailed.value = true;
  } finally {
    scanController = null;
  }
}

function onVisibilityChange() {
  clearTimeout(scanTimer);
  if (!document.hidden && (!initialScan.value.complete || initialScan.value.inProgress)) checkScanStatus();
}
function startRescan() {
  showRescanConfirm.value = true;
}
async function confirmRescan() {
  if (await runRescan() && !disposed) {
    initialScan.value = { inProgress: true, processedCourses: 0, totalCourses: 0 };
    await checkScanStatus();
  }
}
function retryScan() {
  preserveMetadata.value = true;
  confirmRescan();
}

onBeforeMount(() => {
  document.addEventListener('visibilitychange', onVisibilityChange);
  checkScanStatus();
  fetchCourses();
});
onUnmounted(() => {
  disposed = true;
  catalogController?.abort();
  scanController?.abort();
  clearTimeout(searchTimer);
  clearTimeout(scanTimer);
  document.removeEventListener('visibilitychange', onVisibilityChange);
});
</script>
