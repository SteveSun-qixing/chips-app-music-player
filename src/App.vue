<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { createTranslator } from './locales/messages';
import { KernelFileRelay } from './services/file-relay';
import { findActiveLyricIndex, type LyricLine } from './services/lrc-parser';
import { getPluginSelfInfo, setWindowTitle } from './services/bridge-client';
import { getFileNameWithoutExtension } from './services/path-utils';
import {
  isAudioExtension,
  isCoverExtension,
  isLyricExtension,
  loadCoverFromPath,
  loadLyricsFromPath,
  loadTrack,
} from './services/track-loader';
import type { ForwardedFileIntent } from './types/plugin-init';
import defaultCover from './assets/default-cover.svg';

const t = createTranslator('zh-CN');
const relay = new KernelFileRelay();

const audioRef = ref<HTMLAudioElement | null>(null);

const audioUrl = ref('');
const coverUrl = ref('');
const trackTitle = ref('');
const trackPath = ref('');
const forwardedSource = ref('');

const lyrics = ref<LyricLine[]>([]);
const activeLyricIndex = ref(-1);

const currentTime = ref(0);
const duration = ref(0);
const isPlaying = ref(false);
const isLoading = ref(false);
const autoPlayPending = ref(false);

const statusMessage = ref(t('waitingForForward'));
const errorMessage = ref('');

let stopRelay: (() => void) | null = null;

function revokeObjectUrl(url: string): void {
  if (url.startsWith('blob:')) {
    URL.revokeObjectURL(url);
  }
}

function replaceAudioUrl(nextUrl: string): void {
  if (audioUrl.value) {
    revokeObjectUrl(audioUrl.value);
  }
  audioUrl.value = nextUrl;
}

function replaceCoverUrl(nextUrl: string): void {
  if (coverUrl.value) {
    revokeObjectUrl(coverUrl.value);
  }
  coverUrl.value = nextUrl;
}

function clearError(): void {
  errorMessage.value = '';
}

function setStatus(value: string): void {
  statusMessage.value = value;
}

async function playAudio(): Promise<void> {
  const audio = audioRef.value;
  if (!audio || !audioUrl.value) {
    return;
  }

  try {
    await audio.play();
  } catch {
    autoPlayPending.value = false;
  }
}

function pauseAudio(): void {
  const audio = audioRef.value;
  if (!audio) {
    return;
  }

  audio.pause();
}

function togglePlay(): void {
  if (!audioUrl.value) {
    return;
  }

  if (isPlaying.value) {
    pauseAudio();
  } else {
    void playAudio();
  }
}

function updateLyricsProgress(time: number): void {
  activeLyricIndex.value = findActiveLyricIndex(lyrics.value, time);
}

function handleTimeUpdate(): void {
  const audio = audioRef.value;
  if (!audio) {
    return;
  }

  currentTime.value = audio.currentTime;
  updateLyricsProgress(audio.currentTime);
}

function handleLoadedMetadata(): void {
  const audio = audioRef.value;
  if (!audio) {
    return;
  }

  duration.value = Number.isFinite(audio.duration) ? audio.duration : 0;

  if (autoPlayPending.value) {
    autoPlayPending.value = false;
    void playAudio();
  }
}

function handleAudioPlay(): void {
  isPlaying.value = true;
}

function handleAudioPause(): void {
  isPlaying.value = false;
}

function handleSeek(event: Event): void {
  const input = event.target as HTMLInputElement;
  const nextValue = Number.parseFloat(input.value);
  const audio = audioRef.value;
  if (!audio || Number.isNaN(nextValue)) {
    return;
  }

  audio.currentTime = nextValue;
  currentTime.value = nextValue;
  updateLyricsProgress(nextValue);
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '0:00';
  }

  const minutes = Math.floor(seconds / 60);
  const remain = Math.floor(seconds % 60);
  return `${minutes}:${remain.toString().padStart(2, '0')}`;
}

async function applyAudioIntent(intent: ForwardedFileIntent): Promise<void> {
  isLoading.value = true;
  clearError();
  setStatus(t('loading'));

  const loaded = await loadTrack(intent.path);

  replaceAudioUrl(loaded.audioUrl);
  trackTitle.value = getFileNameWithoutExtension(loaded.title);
  trackPath.value = loaded.path;
  forwardedSource.value = intent.source ?? 'kernel';

  if (loaded.coverUrl) {
    replaceCoverUrl(loaded.coverUrl);
  } else {
    replaceCoverUrl('');
  }

  lyrics.value = loaded.lyrics;
  currentTime.value = 0;
  duration.value = 0;
  activeLyricIndex.value = -1;
  autoPlayPending.value = true;

  if (lyrics.value.length > 0) {
    setStatus(t('lyricsLoaded'));
  } else {
    setStatus(t('waitingForForward'));
  }
}

async function applyLyricIntent(intent: ForwardedFileIntent): Promise<void> {
  isLoading.value = true;
  clearError();

  const loadedLyrics = await loadLyricsFromPath(intent.path);
  lyrics.value = loadedLyrics;
  updateLyricsProgress(currentTime.value);
  trackPath.value = trackPath.value || intent.path;
  forwardedSource.value = intent.source ?? 'kernel';
  setStatus(t('lyricsLoaded'));
}

async function applyCoverIntent(intent: ForwardedFileIntent): Promise<void> {
  isLoading.value = true;
  clearError();

  const nextCover = await loadCoverFromPath(intent.path);
  replaceCoverUrl(nextCover);
  forwardedSource.value = intent.source ?? 'kernel';
  setStatus(t('coverLoaded'));
}

async function handleForwardedIntent(intent: ForwardedFileIntent): Promise<void> {
  const extension = intent.extension.toLowerCase();

  try {
    if (isAudioExtension(extension)) {
      await applyAudioIntent(intent);
    } else if (isLyricExtension(extension)) {
      await applyLyricIntent(intent);
    } else if (isCoverExtension(extension)) {
      await applyCoverIntent(intent);
    } else {
      setStatus(t('unsupportedFile'));
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    errorMessage.value = `${t('relayFailed')}: ${message}`;
  } finally {
    isLoading.value = false;
  }
}

const displayTitle = computed(() => trackTitle.value || t('appTitle'));
const displayCover = computed(() => coverUrl.value || defaultCover);
const progressMax = computed(() => (duration.value > 0 ? duration.value : 0));
const progressValue = computed(() => (duration.value > 0 ? Math.min(currentTime.value, duration.value) : 0));
const lyricsShift = computed(() => `${Math.max(0, activeLyricIndex.value) * -58}px`);

const playerStyle = computed<Record<string, string>>(() => ({
  '--cover-blur': `url("${displayCover.value}")`,
}));

const lyricTrackStyle = computed<Record<string, string>>(() => ({
  '--lyrics-shift': lyricsShift.value,
}));

watch(audioUrl, () => {
  const audio = audioRef.value;
  if (!audio) {
    return;
  }

  audio.load();
});

onMounted(async () => {
  stopRelay = relay.start((intent) => {
    void handleForwardedIntent(intent);
  });

  const pluginSelf = await getPluginSelfInfo();
  const title = pluginSelf ? `${t('appTitle')} · ${pluginSelf.id}` : t('appTitle');
  try {
    await setWindowTitle(title);
  } catch {
    // ignore in mock-only browser mode
  }
});

onBeforeUnmount(() => {
  stopRelay?.();
  stopRelay = null;

  if (audioUrl.value) {
    revokeObjectUrl(audioUrl.value);
  }
  if (coverUrl.value) {
    revokeObjectUrl(coverUrl.value);
  }
});
</script>

<template>
  <main class="music-player" :style="playerStyle">
    <section class="music-player__panel music-player__left">
      <img class="music-player__cover" :src="displayCover" :alt="displayTitle" />

      <h1 class="music-player__title">{{ displayTitle }}</h1>

      <div class="music-player__meta">
        <p v-if="trackPath">
          {{ t('playingFrom') }}：{{ trackPath }}
        </p>
        <p v-if="forwardedSource">
          {{ t('forwardedFrom') }}：{{ forwardedSource }}
        </p>
      </div>

      <p class="music-player__hint">{{ t('relayHint') }}</p>
      <p v-if="!errorMessage" class="music-player__status">{{ statusMessage }}</p>
      <p v-else class="music-player__status music-player__status--error">{{ errorMessage }}</p>

      <div class="music-player__progress">
        <input
          type="range"
          min="0"
          :max="progressMax"
          :value="progressValue"
          step="0.01"
          :disabled="!audioUrl || progressMax <= 0"
          @input="handleSeek"
        />
        <div class="music-player__time">
          <span>{{ formatTime(currentTime) }}</span>
          <span>{{ formatTime(duration) }}</span>
        </div>
      </div>

      <div class="music-player__controls">
        <button class="music-player__button" :disabled="!audioUrl || isLoading" @click="togglePlay">
          {{ isPlaying ? t('pause') : t('play') }}
        </button>
      </div>

      <audio
        ref="audioRef"
        :src="audioUrl || undefined"
        preload="metadata"
        @timeupdate="handleTimeUpdate"
        @loadedmetadata="handleLoadedMetadata"
        @play="handleAudioPlay"
        @pause="handleAudioPause"
      />
    </section>

    <section class="music-player__panel music-player__right">
      <div class="music-player__lyrics-mask">
        <div v-if="lyrics.length > 0" class="music-player__lyrics-track" :style="lyricTrackStyle">
          <p
            v-for="(line, index) in lyrics"
            :key="`${line.time}-${index}`"
            :class="[
              'music-player__lyric-line',
              index === activeLyricIndex ? 'music-player__lyric-line--active' : '',
            ]"
          >
            {{ line.text }}
          </p>
        </div>
        <p v-else class="music-player__lyrics-empty">{{ t('noLyrics') }}</p>
      </div>
    </section>
  </main>
</template>
