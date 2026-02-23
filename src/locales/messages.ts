export const messages = {
  'zh-CN': {
    appTitle: '薯片音乐播放器',
    waitingForForward: '等待薯片内核转发音乐文件...',
    relayHint: '该应用仅接收内核转发文件，不直接访问外部文件系统。',
    unsupportedFile: '暂不支持该文件类型，请转发音频、歌词或封面文件。',
    relayFailed: '文件中转处理失败',
    noLyrics: '暂无歌词',
    play: '播放',
    pause: '暂停',
    loading: '正在加载文件...',
    lyricsLoaded: '歌词已更新',
    coverLoaded: '封面已更新',
    playingFrom: '当前文件',
    forwardedFrom: '转发来源',
  },
  'en-US': {
    appTitle: 'Chips Music Player',
    waitingForForward: 'Waiting for forwarded file from Chips kernel...',
    relayHint: 'This app only accepts kernel-forwarded files and never opens external files directly.',
    unsupportedFile: 'Unsupported file type. Forward an audio, lyrics, or cover file.',
    relayFailed: 'Failed to process forwarded file',
    noLyrics: 'No lyrics',
    play: 'Play',
    pause: 'Pause',
    loading: 'Loading file...',
    lyricsLoaded: 'Lyrics updated',
    coverLoaded: 'Cover updated',
    playingFrom: 'Current file',
    forwardedFrom: 'Forward source',
  },
} as const;

export type LocaleKey = keyof typeof messages;
export type MessageKey = keyof typeof messages['zh-CN'];

export function createTranslator(locale: LocaleKey = 'zh-CN') {
  return (key: MessageKey): string => {
    const localeMessages = messages[locale] ?? messages['zh-CN'];
    return localeMessages[key] ?? messages['zh-CN'][key];
  };
}
