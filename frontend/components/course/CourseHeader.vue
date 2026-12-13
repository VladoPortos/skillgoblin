<template>
  <header class="bg-white dark:bg-gray-800 border-b dark:border-gray-700">
    <div class="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2 sm:py-3.5 flex flex-wrap md:flex-nowrap gap-1 md:gap-4 justify-between items-center">
      <div class="flex items-center min-w-0 flex-1">
        <button type="button" aria-label="Back to courses" @click="navigateBack" class="-ml-2 mr-1 sm:mr-2 size-10 grid place-items-center shrink-0 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clip-rule="evenodd" />
          </svg>
        </button>
        <NuxtLink to="/courses" class="hidden lg:flex items-center mr-5 pr-5 border-r dark:border-gray-600 hover:opacity-80 transition-opacity" :aria-label="`${branding.name} home`">
          <img :src="'/api/logo'" :alt="`${branding.name} Logo`" class="w-8 h-8 mr-2 rounded-lg" />
          <span class="text-lg font-bold text-gray-900 dark:text-white">{{ branding.name }}</span>
        </NuxtLink>
        <h1 class="text-lg sm:text-xl font-semibold text-gray-900 dark:text-white [overflow-wrap:anywhere] line-clamp-2" :title="course?.title">
          {{ course?.title || 'Loading…' }}
        </h1>
      </div>
      <div class="flex items-center justify-between md:justify-end gap-1 sm:gap-2 w-full md:w-auto">
        <button 
          type="button"
          @click="$emit('toggle-favorite')"
          class="size-10 grid place-items-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
          :disabled="!canSave"
          :class="isFavorite ? 'text-amber-500 dark:text-amber-400' : 'text-gray-500 dark:text-gray-400'"
          :title="isFavorite ? 'Remove from favorites' : 'Add to favorites'"
          :aria-pressed="isFavorite"
          :aria-label="isFavorite ? 'Remove from favorites' : 'Add to favorites'"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
          </svg>
        </button>
        <button 
          type="button"
          @click="$emit('mark-completed')"
          class="size-10 grid place-items-center rounded-lg text-gray-500 dark:text-gray-400 hover:text-green-600 dark:hover:text-green-400 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40"
          :disabled="!canSave || !totalVideos"
          title="Mark course as completed"
          aria-label="Mark course as completed"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd" />
          </svg>
        </button>
        <button 
          type="button"
          @click="$emit('reset-progress')"
          class="size-10 grid place-items-center rounded-lg text-gray-500 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40"
          :disabled="!canSave || !totalVideos"
          title="Reset course progress"
          aria-label="Reset course progress"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clip-rule="evenodd" />
          </svg>
        </button>
        <div class="hidden md:block mx-2 h-6 border-l dark:border-gray-600"></div>
        <UserProfile
          :user="user"
          @logout="$emit('logout')"
          @delete="$emit('delete')"
          @manage="$emit('manage')"
          @admin="$emit('admin')"
          @rescan="$emit('rescan')"
        />
        <ThemeToggle />
      </div>
    </div>
  </header>
</template>

<script setup>
import { useRouter } from 'vue-router';
import ThemeToggle from '../ThemeToggle.vue';
import UserProfile from '../UserProfile.vue';

const branding = useRuntimeConfig().public.branding;

// Setup router for navigation
const router = useRouter();

// Define props
defineProps({
  course: {
    type: Object,
    required: true
  },
  totalVideos: {
    type: Number,
    default: 0
  },
  canSave: {
    type: Boolean,
    default: false
  },
  isFavorite: {
    type: Boolean,
    default: false
  },
  user: {
    type: Object,
    required: true
  }
});

// Define emitted events
defineEmits(['toggle-favorite', 'mark-completed', 'reset-progress', 'logout', 'delete', 'manage', 'admin', 'rescan']);

// Navigation method (back arrow only — Delete Account routes to the parent
// page's confirmation modal so the destructive action stays gated).
function navigateBack() {
  const previous = window.history.state?.back;
  if (typeof previous === 'string' && previous.split('?')[0] === '/courses') router.back();
  else router.push('/courses');
}
</script>
