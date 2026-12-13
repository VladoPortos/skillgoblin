<template>
  <select :value="selectedCategory" aria-label="Filter by category"
    class="min-w-0 sm:max-w-52 rounded-lg border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 pl-3 pr-9 text-sm focus:ring-primary-500 focus:border-primary-500"
    @change="$emit('select-category', $event.target.value)">
    <option value="all">All categories</option>
    <option v-for="category in categories" :key="category" :value="category">
      {{ category }} ({{ categoryCounts[category] || 0 }})
    </option>
  </select>
</template>

<script setup>
defineProps({
  categories: { type: Array, required: true },
  selectedCategory: { type: String, default: 'all' },
  categoryCounts: { type: Object, required: true }
});
defineEmits(['select-category']);
</script>
