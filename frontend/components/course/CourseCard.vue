<template>
  <article class="group relative flex flex-col rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:border-primary-400 dark:hover:border-primary-400 transition-colors">
    <NuxtLink :to="courseLink" :aria-label="`Open course ${course.title}`"
      class="flex flex-col grow rounded-xl focus-visible:ring-2 focus-visible:ring-primary-500">
      <div class="aspect-video relative overflow-hidden rounded-t-[11px] bg-gray-100 dark:bg-gray-950">
        <img :src="thumbnailUrl" alt="" width="480" height="270" loading="lazy"
          class="w-full h-full object-cover" @error="imageFailed = true" />
        <span v-if="course.isNew" data-testid="course-new-badge" :title="newBadgeTitle"
          class="absolute top-3 left-3 px-2 py-1 rounded-md bg-primary-700 text-white text-xs font-semibold">New</span>
        <div v-if="course.started" class="absolute bottom-0 inset-x-0 h-1 bg-gray-950/40">
          <div class="h-full bg-emerald-400" :style="{ width: progress + '%' }"></div>
        </div>
      </div>
      <div class="flex flex-col grow px-4 sm:px-5 pt-4 pb-4">
        <div class="flex flex-wrap gap-x-2 gap-y-1 items-center text-xs font-medium text-gray-600 dark:text-gray-400">
          <span class="text-primary-700 dark:text-primary-300 [overflow-wrap:anywhere]">{{ course.category }}</span>
          <span aria-hidden="true">·</span>
          <span>{{ course.videoCount }} {{ course.videoCount === 1 ? 'video' : 'videos' }}</span>
          <template v-if="formattedReleaseDate">
            <span aria-hidden="true">·</span>
            <span>{{ formattedReleaseDate }}</span>
          </template>
          <svg v-if="course.favorite" class="ml-auto size-4 text-amber-500 dark:text-amber-400" role="img" aria-label="Favorite" viewBox="0 0 24 24" fill="currentColor">
            <path d="m12 2 3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5L7 14.5l-5-5 7-1Z" />
          </svg>
        </div>
        <h3 class="mt-1.5 text-lg font-semibold leading-snug text-gray-950 dark:text-white line-clamp-2 [overflow-wrap:anywhere]">{{ course.title }}</h3>
        <p v-if="course.description && course.description !== 'Course: ' + course.title"
          class="mt-1.5 text-sm text-gray-600 dark:text-gray-300 line-clamp-2 [overflow-wrap:anywhere]">{{ course.description }}</p>
        <div class="mt-auto pt-4 flex flex-wrap items-center gap-x-3 gap-y-1 pr-9 text-sm">
          <span class="inline-flex items-center gap-1.5 font-semibold text-primary-700 dark:text-primary-300 group-hover:underline">
            <svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M5 3a1 1 0 0 1 1.52-.85l11 7a1 1 0 0 1 0 1.7l-11 7A1 1 0 0 1 5 17Z" /></svg>
            {{ actionLabel }}
          </span>
          <span v-if="course.started" class="text-xs tabular-nums text-gray-600 dark:text-gray-400">
            {{ course.complete ? 'Completed' : progress + '% watched' }}
          </span>
        </div>
      </div>
    </NuxtLink>

    <button v-if="isAdmin" type="button" @click="$emit('edit-course', course)" title="Edit course" aria-label="Edit course"
      class="absolute top-2 right-2 size-9 grid place-items-center rounded-lg bg-gray-950/70 text-white hover:bg-gray-950">
      <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="m15 5 4 4M4 16 17 3a2.83 2.83 0 0 1 4 4L8 20l-5 1z" />
      </svg>
    </button>
    <button type="button" @click="details.showModal()" title="Read more" :aria-label="`Read more about ${course.title}`"
      class="absolute bottom-1.5 right-2.5 size-10 grid place-items-center rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 hover:text-primary-700 dark:hover:text-white">
      <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-9v.5" />
      </svg>
    </button>

    <dialog ref="details" :aria-label="course.title" class="m-auto w-[calc(100%-2rem)] max-w-md max-h-[85dvh] rounded-xl bg-white dark:bg-gray-800 text-inherit backdrop:bg-black/60"
      @click.self="details.close()">
      <div>
        <img :src="thumbnailUrl" alt="" loading="lazy" class="w-full aspect-video object-cover" />
        <button type="button" @click="details.close()" aria-label="Close course details"
          class="absolute top-3 right-3 rounded-lg bg-gray-950/80 text-white p-2">
          <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6" /></svg>
        </button>
        <div class="p-6 [overflow-wrap:anywhere]">
          <h2 class="font-semibold text-xl">{{ course.title }}</h2>
          <p class="mt-2 text-sm text-gray-600 dark:text-gray-300">{{ course.category }} · {{ course.videoCount }} {{ course.videoCount === 1 ? 'video' : 'videos' }} {{ formattedReleaseDate ? '· ' + formattedReleaseDate : '' }}</p>
          <p class="my-5 whitespace-pre-line">{{ course.description }}</p>
          <NuxtLink :to="courseLink" class="inline-block px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700" @click="details.close()">{{ actionLabel }}</NuxtLink>
        </div>
      </div>
    </dialog>
  </article>
</template>

<script setup>
import { ref, computed, watch } from 'vue';

const props = defineProps({
  course: { type: Object, required: true },
  progressUnavailable: Boolean,
  progress: { type: Number, default: 0 },
  isAdmin: { type: Boolean, default: false }
});
defineEmits(['edit-course']);

const details = ref(null);
const courseLink = computed(() => '/courses/' + encodeURIComponent(props.course.id));
const actionLabel = computed(() => {
  if (props.progressUnavailable || !props.course.videoCount) return 'View course';
  if (props.course.complete) return 'Review course';
  return props.course.started ? 'Resume' : 'Start course';
});
const imageFailed = ref(false);
watch(() => props.course.lastUpdate, () => { imageFailed.value = false; });
const thumbnailUrl = computed(() => {
  if (!props.course.thumbnail || imageFailed.value) return '/images/placeholder.png';
  const base = '/api/course-thumbnail/' + encodeURIComponent(props.course.id);
  return props.course.lastUpdate ? base + '?t=' + encodeURIComponent(props.course.lastUpdate) : base;
});

const formattedReleaseDate = computed(() => {
  const value = props.course.releaseDate?.trim();
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-US', {
    month: 'short', year: 'numeric', timeZone: 'UTC'
  });
});

const newBadgeTitle = computed(() => {
  const date = new Date(String(props.course.created_at).replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? 'Recently added' : 'Added ' + date.toLocaleDateString();
});
</script>
