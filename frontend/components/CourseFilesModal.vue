<template>
  <dialog ref="dialog" aria-labelledby="file-title" @close="$emit('close')" @click.self="dialog.close()"
    class="m-auto w-[calc(100%-2rem)] max-w-2xl max-h-[85dvh] rounded-xl bg-white dark:bg-gray-800 text-inherit backdrop:bg-black/60">
    <div class="p-4 sm:p-6 [overflow-wrap:anywhere]">
      <div class="flex items-start gap-3 justify-between mb-5">
        <div>
          <h2 id="file-title" class="text-xl font-semibold">Course files</h2>
          <p class="mt-1 text-sm text-gray-600 dark:text-gray-300">{{ courseTitle }}</p>
        </div>
        <button type="button" class="grid place-items-center size-10 shrink-0 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
          aria-label="Close course files" @click="dialog.close()">
          <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6" /></svg>
        </button>
      </div>
      <p v-if="loading" role="status">Loading files…</p>
      <p v-else-if="failed" role="alert">
        Could not load course files.
        <button type="button" class="font-semibold underline" @click="fetchFiles">Retry</button>
      </p>
      <p v-else-if="!folders.length" role="status">No supplementary files found for this course.</p>
      <details v-for="group in folders" :key="group.relativePathForDisplay" open class="border-t dark:border-gray-700">
        <summary class="py-3 font-semibold cursor-pointer">{{ group.folderName }}
          <span class="ml-1 text-sm font-normal text-gray-600 dark:text-gray-400">
            {{ group.files.length }} {{ group.files.length === 1 ? 'file' : 'files' }}
          </span>
        </summary>
        <ul class="pb-2">
          <li v-for="file in group.files" :key="file.downloadPath" class="flex items-center justify-between gap-3 pb-3 text-sm">
            <div class="min-w-0">
              {{ file.name }}
              <div class="mt-1 text-xs text-gray-600 dark:text-gray-400">{{ file.formattedSize }}</div>
            </div>
            <a :href="downloadUrl(file.downloadPath)" :download="file.name" :aria-label="'Download ' + file.name"
              class="shrink-0 flex gap-1.5 items-center min-h-10 px-2.5 rounded-lg text-primary-700 dark:text-primary-300 hover:bg-primary-50 dark:hover:bg-primary-950 font-semibold">
              <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>
              </svg>
              Download
            </a>
          </li>
        </ul>
      </details>
    </div>
  </dialog>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';

const props = defineProps({ courseId: String, courseTitle: String });
defineEmits(['close']);

const dialog = ref(null);
const folders = ref([]);
const loading = ref(true);
const failed = ref(false);
const controller = new AbortController();
const base = '/api/courses/' + encodeURIComponent(props.courseId);
const downloadUrl = path => base + '/download-file?filePath=' + encodeURIComponent(path);

async function fetchFiles() {
  loading.value = true;
  failed.value = false;
  try {
    const data = await $fetch(base + '/list-files', { signal: controller.signal });
    if (!data.success) throw new Error('File list unavailable');
    folders.value = data.filesByFolder;
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  dialog.value.showModal();
  fetchFiles();
});
onBeforeUnmount(() => controller.abort());
</script>
