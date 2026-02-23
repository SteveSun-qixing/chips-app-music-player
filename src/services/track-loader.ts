import { decodeBase64ToBytes, readFileAsBase64, readFileAsText } from './bridge-client';
import { parseLrc, type LyricLine } from './lrc-parser';
import {
  getDirectoryPath,
  getFileExtension,
  getFileName,
  getFileNameWithoutExtension,
  joinDirectoryAndName,
} from './path-utils';

export interface LoadedTrack {
  path: string;
  title: string;
  extension: string;
  audioUrl: string;
  lyrics: LyricLine[];
  lyricsPath?: string;
  coverUrl?: string;
  coverPath?: string;
}

const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.ogg', '.flac', '.m4a', '.aac']);
const LYRIC_EXTENSIONS = new Set(['.lrc']);
const COVER_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const MIME_BY_EXTENSION: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export function isAudioExtension(extension: string): boolean {
  return AUDIO_EXTENSIONS.has(extension.toLowerCase());
}

export function isLyricExtension(extension: string): boolean {
  return LYRIC_EXTENSIONS.has(extension.toLowerCase());
}

export function isCoverExtension(extension: string): boolean {
  return COVER_EXTENSIONS.has(extension.toLowerCase());
}

function toBlobUrl(base64: string, mimeType: string): string {
  const bytes = decodeBase64ToBytes(base64);
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const blob = new Blob([buffer], { type: mimeType });
  return URL.createObjectURL(blob);
}

async function tryLoadLyricsByPath(path: string): Promise<LyricLine[] | null> {
  try {
    const content = await readFileAsText(path);
    const lyrics = parseLrc(content);
    return lyrics.length > 0 ? lyrics : [];
  } catch {
    return null;
  }
}

async function tryLoadCoverByPath(path: string): Promise<string | null> {
  const extension = getFileExtension(path).toLowerCase();
  const mimeType = MIME_BY_EXTENSION[extension] ?? 'image/*';

  try {
    const imageData = await readFileAsBase64(path);
    return toBlobUrl(imageData.content, mimeType);
  } catch {
    return null;
  }
}

export async function loadTrack(path: string): Promise<LoadedTrack> {
  const extension = getFileExtension(path).toLowerCase();
  if (!isAudioExtension(extension)) {
    throw new Error(`Unsupported audio file: ${path}`);
  }

  const audioData = await readFileAsBase64(path);
  const mimeType = MIME_BY_EXTENSION[extension] ?? 'audio/*';
  const audioUrl = toBlobUrl(audioData.content, mimeType);

  const directory = getDirectoryPath(path);
  const baseName = getFileNameWithoutExtension(path);

  const lyricPath = joinDirectoryAndName(directory, `${baseName}.lrc`);
  const lyrics = (await tryLoadLyricsByPath(lyricPath)) ?? [];

  let coverPath: string | undefined;
  let coverUrl: string | undefined;

  for (const ext of COVER_EXTENSIONS) {
    const candidatePath = joinDirectoryAndName(directory, `${baseName}${ext}`);
    const loadedCover = await tryLoadCoverByPath(candidatePath);
    if (loadedCover) {
      coverPath = candidatePath;
      coverUrl = loadedCover;
      break;
    }
  }

  return {
    path,
    title: getFileName(path),
    extension,
    audioUrl,
    lyrics,
    ...(lyrics.length > 0 ? { lyricsPath: lyricPath } : {}),
    ...(coverPath ? { coverPath } : {}),
    ...(coverUrl ? { coverUrl } : {}),
  };
}

export async function loadLyricsFromPath(path: string): Promise<LyricLine[]> {
  const extension = getFileExtension(path).toLowerCase();
  if (!isLyricExtension(extension)) {
    throw new Error(`Unsupported lyric file: ${path}`);
  }

  const content = await readFileAsText(path);
  return parseLrc(content);
}

export async function loadCoverFromPath(path: string): Promise<string> {
  const extension = getFileExtension(path).toLowerCase();
  if (!isCoverExtension(extension)) {
    throw new Error(`Unsupported cover file: ${path}`);
  }

  const imageData = await readFileAsBase64(path);
  const mimeType = MIME_BY_EXTENSION[extension] ?? 'image/*';
  return toBlobUrl(imageData.content, mimeType);
}
