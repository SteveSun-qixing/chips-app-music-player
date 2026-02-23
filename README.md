# chips-app-music-player

`chips-app-music-player` 是一个薯片生态应用插件。它基于开源项目 `AM-Like Music Player With Lyrics`（MIT）迁移，并改造为“仅接受薯片内核转发文件”的播放模式。

## 核心约束

- 不提供本地文件选择入口
- 不直接与外界文件系统交互
- 仅通过 `window.chips` 桥接 API 读取内核转发的文件
- 内置文件中转模块：处理 `chips:plugin-init` 与转发事件载荷

## 支持文件

- 音频：`.mp3` `.wav` `.ogg` `.flac` `.m4a` `.aac`
- 歌词：`.lrc`
- 封面：`.jpg` `.jpeg` `.png` `.webp`

当接收到音频文件时，会自动尝试加载同目录同名 `.lrc` 与封面图片。

## 开发

```bash
pnpm install
pnpm dev
```

## 验证

```bash
pnpm test
pnpm build
pnpm validate
```

## 开源迁移说明

- 源项目路径：`OpenSourceProjectProcessingWorkspace/musicplayer-module/MusicPlayer-repo`
- 源项目许可证：MIT
- 本插件保留了“专辑封面 + 播放控制 + 滚动歌词”核心体验，并按薯片生态桥接规范完成改造。

## License

MIT
