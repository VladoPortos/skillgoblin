<template>
  <nav class="w-full sm:w-auto -mb-px flex justify-between sm:justify-start gap-1 sm:gap-7" aria-label="Course views">
    <button
      v-for="tab in tabs" :key="tab.id" type="button"
      :aria-pressed="activeTab === tab.id"
      @click="$emit('select-tab', tab.id)"
      class="flex items-center justify-center gap-2 min-h-11 py-2.5 sm:py-3 border-b-2 font-semibold text-xs min-[380px]:text-[13px] sm:text-sm"
      :class="activeTab === tab.id ? 'border-primary-600 dark:border-primary-400 text-primary-700 dark:text-primary-300' : 'border-transparent text-gray-600 hover:text-gray-950 dark:text-gray-400 dark:hover:text-white'"
    >
      <svg class="hidden sm:block size-4" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path v-if="tab.id === 'all'" d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />
        <path v-if="tab.id === 'inProgress'" d="M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM10 8l6 4-6 4Z" />
        <path v-if="tab.id === 'favorites'" d="m12 2 3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5L7 14.5l-5-5 7-1Z" />
        <path v-if="tab.id === 'completed'" d="M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM8 12l3 3 5-6" />
      </svg>
      {{ tab.name }}
    </button>
  </nav>
</template>

<script setup>
defineProps({
  /**
   * Array of tab objects to display
   * Each tab should have at least an id and name property
   * Example: [{ id: 'all', name: 'All Courses' }, { id: 'favorites', name: 'Favorites' }]
   */
  tabs: {
    type: Array,
    required: true,
    validator: (value) => {
      // Ensure each tab has at least id and name properties
      return value.every(tab => tab.id !== undefined && tab.name !== undefined);
    }
  },
  
  /**
   * Currently active tab ID
   */
  activeTab: {
    type: String,
    required: true
  }
});

/**
 * Emit events when a tab is selected
 * @event select-tab - Emitted when a tab button is clicked with the tab ID as payload
 */
defineEmits(['select-tab']);
</script>
