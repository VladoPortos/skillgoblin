<template>
  <div class="shrink-0 flex">
    <button
      @click="$emit('toggle-completion')"
      class="rounded-full flex items-center justify-center size-9 hover:bg-gray-200 dark:hover:bg-gray-600"
      :class="isCompleted ? 'text-emerald-700 dark:text-emerald-400' : 'text-gray-600 dark:text-gray-300'"
      :aria-pressed="isCompleted"
      :aria-label="(isCompleted ? 'Mark incomplete, ' : 'Mark completed, ') + title"
      :title="isCompleted ? 'Mark incomplete' : 'Mark completed'"
    >
      <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
        <path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" />
      </svg>
    </button>
    <button
      v-if="showResetButton"
      @click="$emit('reset-progress')"
      class="rounded-full flex items-center justify-center size-9 text-gray-500 dark:text-gray-400 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950 dark:hover:text-red-300"
      title="Reset progress"
      :aria-label="'Reset progress for ' + title"
    >
      <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
        <path fill-rule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clip-rule="evenodd" />
      </svg>
    </button>
  </div>
</template>

<script setup>
// Props for the component
defineProps({
  title: String,
  isCompleted: {
    type: Boolean,
    default: false
  },
  showResetButton: {
    type: Boolean,
    default: true
  }
});

// Define emitted events
defineEmits(['toggle-completion', 'reset-progress']);
</script>
