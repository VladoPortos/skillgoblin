<template>
  <div class="mt-4 sm:mt-5 flex flex-wrap justify-between items-center gap-x-3 gap-y-3">
    <div class="min-w-0 flex-auto sm:flex-1 [overflow-wrap:anywhere]" aria-live="polite">
      <h2 class="text-xl sm:text-2xl font-semibold leading-snug text-gray-950 dark:text-white">{{ video.title }}</h2>
      <div class="mt-1 flex flex-wrap gap-x-2 text-sm text-gray-600 dark:text-gray-400">
        <span>{{ lessonTitle }}</span>
        <span v-if="isCompleted || progressPercentage > 0" aria-hidden="true">·</span>
        <span v-if="isCompleted" class="text-emerald-700 dark:text-emerald-400">Completed</span>
        <span v-else-if="progressPercentage > 0" class="tabular-nums">{{ Math.round(progressPercentage) }}% watched</span>
      </div>
    </div>
    <div class="flex items-center gap-2 w-full sm:w-auto text-sm font-semibold">
      <button type="button" class="flex-1 flex items-center justify-center gap-1 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800 px-3 h-10 disabled:opacity-40"
        aria-label="Previous video" :disabled="!hasPrevious" @click="$emit('previous')">
        <svg class="size-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>
        Previous
      </button>
      <button type="button" class="flex-1 flex items-center justify-center gap-1 rounded-lg bg-primary-600 text-white hover:bg-primary-700 px-4 h-10 disabled:opacity-40"
        aria-label="Next video" :disabled="!hasNext" @click="$emit('next')">
        Next
        <svg class="size-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
      </button>
    </div>
  </div>
</template>

<script setup>
defineProps({
  video: { type: Object, required: true },
  lessonTitle: String,
  isCompleted: Boolean,
  progressPercentage: Number,
  hasPrevious: Boolean,
  hasNext: Boolean
});
defineEmits(['previous', 'next']);
</script>
