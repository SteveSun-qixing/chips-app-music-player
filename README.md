# chips-app-music-player

`chips-app-music-player` 是一个薯片生态应用插件。它基于开源项目 `AM-Like Music Player With Lyrics`（MIT）迁移，并改造为“仅接受薯片内核转发文件”的播放模式。

## 核心约束

- 前端界面与交互保留开源项目原版实现
- 运行在薯片主机时仅通过 `window.chips` Bridge API 读取文件
- 内置文件中转模块，接收 `chips:plugin-init` 和转发事件载荷
- 点击音乐图标在主机环境下通过 `chips.dialog.showOpenDialog` 选择文件

## 支持文件

- 音频：`.mp3` `.wav` `.ogg` `.flac` `.m4a` `.aac`
- 歌词：`.lrc`
- 封面：`.jpg` `.jpeg` `.png` `.webp`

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
- 本插件使用原版 `index.html`/`index.css`/`index.js` 作为前端基础，仅增加底层桥接适配。

## License

MIT
