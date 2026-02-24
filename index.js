import {
    buildForwardFingerprint,
    extractPathsFromDropData,
    parseForwardPayload
} from "./src/runtime/file-transit";
import {
    getBridgeErrorSummary,
    isDialogOpenPermissionError
} from "./src/runtime/bridge-error";

const svgcontainer = document.querySelector(".svgcontainer");
const audioFileInput = document.querySelector(".audiofile");
const audioPlayer = document.querySelector(".player");
audioPlayer.loop = true;
const progressBar = document.querySelector(".processbar");
const process = document.querySelector(".process");
const startTime = document.querySelector(".start");
const endTime = document.querySelector(".end");
const justSvg = document.querySelector(".svg");
const playBtn = document.querySelector(".play");
const pauseBtn = document.querySelector(".pause");
const audioName = document.querySelector(".name");
const leftContent = document.querySelector(".leftcontent");
const lyricsContainer = document.querySelector(".lyricscontainer");
const rightContent = document.querySelector(".rightcontent");
const mainDiv = document.querySelector(".main");
const processedLines = new Set();
let needProcess = undefined;
let width = 1280;
let height = 720;
let called = false;

// 常量
const LINE_HEIGHT = 20;
const LYRICS_OFFSET = window.innerHeight / 3.5;

let lastLyric = -1
/*
function mainDivScalePosition(width, height) {
    // width: 1280, height: 720 (Image loaded)
    // width: 325, height: 437 (Image unloaded)
    const scaleX = mainDiv.clientWidth / width;
    const scaleY = mainDiv.clientHeight / height;
    const scale = Math.max(scaleX, scaleY);

    mainDiv.style.transform = `scale(${scale})`;
    mainDiv.style.top = `calc(50% - ${mainDiv.clientHeight / 2}px)`;
    mainDiv.style.left = `calc(50% - ${mainDiv.clientWidth / 2}px)`;

    rightContent.style.paddingLeft = `${10 / scaleX}%`;
}

window.addEventListener("resize", () => {
    mainDivScalePosition(width, height);
});
mainDivScalePosition(width, height);
*/
let bgImg = new Image();
bgImg.src = "./default.svg";
let playing = false;
let isDragging = false;
let lrcData;
let lyrics = [];
let allTimes = [];
let lyricsElement = document.querySelector(".lyrics");
let reader;
let imageLoaded = false;
let audioLoaded = false;
let lrcLoaded = false;
let lastForwardFingerprint = "";
let currentTrackDisplayName = "";

const DEFAULT_TRACK_HINT = "点击音乐图标选择音频和 lrc 文件";
const DIALOG_PERMISSION_DENIED_HINT = "无法打开文件选择窗口：缺少 dialog.open 权限，请在 manifest.yaml 的 permissions 中添加 dialog.open 后重新安装插件。";
const DIALOG_OPEN_FAILED_HINT = "打开文件选择窗口失败，请检查日志后重试。";

const MIME_BY_EXTENSION = Object.freeze({
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
    ".flac": "audio/flac",
    ".m4a": "audio/mp4",
    ".aac": "audio/aac",
    ".lrc": "text/plain",
    ".txt": "text/plain",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp"
});

function setTrackHint(message, options = {}) {
    const { isError = false } = options;
    audioName.textContent = message;
    audioName.title = message;
    audioName.classList.toggle("name--error", isError);
}

function restoreTrackHint() {
    if (audioLoaded && currentTrackDisplayName) {
        setTrackHint(currentTrackDisplayName);
        return;
    }

    setTrackHint(DEFAULT_TRACK_HINT);
}

function getBridge() {
    if (typeof window === "undefined") {
        return null;
    }

    const bridge = window.chips;
    if (!bridge || typeof bridge.invoke !== "function") {
        return null;
    }

    return bridge;
}

function extractExtension(path) {
    if (typeof path !== "string") {
        return "";
    }
    const normalized = path.trim().toLowerCase();
    const dotIndex = normalized.lastIndexOf(".");
    if (dotIndex < 0) {
        return "";
    }
    return normalized.slice(dotIndex);
}

function inferMimeType(path) {
    return MIME_BY_EXTENSION[extractExtension(path)] || "application/octet-stream";
}

function basename(path) {
    const normalized = String(path).replace(/\\/g, "/");
    const parts = normalized.split("/");
    return parts[parts.length - 1] || "unknown";
}

function decodeBase64(base64Text) {
    const binaryText = window.atob(base64Text);
    const bytes = new Uint8Array(binaryText.length);
    for (let index = 0; index < binaryText.length; index += 1) {
        bytes[index] = binaryText.charCodeAt(index);
    }
    return bytes;
}

async function readFileAsBrowserFile(path) {
    const bridge = getBridge();
    if (!bridge) {
        throw new Error("Bridge API 不可用");
    }

    const result = await bridge.invoke("file", "read", {
        path,
        encoding: "base64",
        mode: "stream"
    });

    if (!result || typeof result.content !== "string") {
        throw new Error(`读取文件失败: ${path}`);
    }

    const bytes = decodeBase64(result.content);
    const mimeType = inferMimeType(path);
    return new File([bytes], basename(path), { type: mimeType });
}

async function handleFiles(files) {
    if (!files || files.length === 0) {
        return;
    }

    for (const file of files) {
        const fileURL = URL.createObjectURL(file);

        if (file.type.startsWith('image/')) {
            bgImg.src = fileURL;
            imageLoaded = true;
        }

        else if (file.type.startsWith('audio/')) {
            audioPlayer.src = fileURL;
            audioLoaded = true;
            let filename = file.name.replace(/\.[^/.]+$/, "");
            currentTrackDisplayName = filename.length > 30 ? filename.substring(0, 30) + "..." : filename;
            setTrackHint(currentTrackDisplayName);

            if (typeof window.jsmediatags !== "undefined" && typeof window.jsmediatags.read === "function") {
                window.jsmediatags.read(file, {
                    onSuccess: function (tag) {
                        const tags = tag.tags;

                        if (tags.picture) {
                            const { data, format } = tags.picture;
                            let base64String = "";
                            for (let i = 0; i < data.length; i++) {
                                base64String += String.fromCharCode(data[i]);
                            }
                            bgImg.src = `data:${format};base64,${window.btoa(base64String)}`;
                            imageLoaded = true;
                        }

                        if (tags.lyrics && tags.lyrics.lyrics) {
                            processLrcText(tags.lyrics.lyrics);
                        }
                    },
                    onError: function (error) {
                        console.log(error.type, error.info);
                    }
                });
            }
        }

        else if (file.type.startsWith('text/') || file.name.toLowerCase().endsWith(".lrc")) {
            const reader = new FileReader();
            reader.onload = function (e) {
                const buffer = e.target.result;
                const decodedText = decodeBuffer(buffer);
                processLrcText(decodedText);
            };
            reader.readAsArrayBuffer(file);
        }
    }
}

async function consumeForwardPayload(payload) {
    const parsed = parseForwardPayload(payload);
    if (!parsed) {
        return;
    }

    const fingerprint = buildForwardFingerprint(parsed);
    if (fingerprint === lastForwardFingerprint) {
        return;
    }
    lastForwardFingerprint = fingerprint;

    const files = [];
    for (const path of parsed.paths) {
        try {
            files.push(await readFileAsBrowserFile(path));
        } catch (error) {
            console.warn("[music-player] read forwarded file failed", path, error);
        }
    }

    await handleFiles(files);
}

async function openDialogByBridge() {
    const bridge = getBridge();
    if (!bridge || !bridge.dialog || typeof bridge.dialog.showOpenDialog !== "function") {
        setTrackHint("当前环境未提供 chips.dialog.showOpenDialog。", { isError: true });
        return false;
    }

    try {
        const paths = await bridge.dialog.showOpenDialog({
            title: "选择音乐、歌词或封面文件",
            multiSelections: true,
            filters: [
                {
                    name: "音频 + 歌词 + 封面",
                    extensions: ["mp3", "wav", "ogg", "flac", "m4a", "aac", "lrc", "jpg", "jpeg", "png", "webp"]
                },
                { name: "音频", extensions: ["mp3", "wav", "ogg", "flac", "m4a", "aac"] },
                { name: "歌词", extensions: ["lrc"] },
                { name: "图片", extensions: ["jpg", "jpeg", "png", "webp"] }
            ]
        });

        if (!paths || paths.length === 0) {
            restoreTrackHint();
            return true;
        }

        restoreTrackHint();
        await consumeForwardPayload({
            paths,
            source: "dialog",
            requestedAt: new Date().toISOString()
        });
        return true;
    } catch (error) {
        const bridgeError = getBridgeErrorSummary(error);

        if (isDialogOpenPermissionError(error)) {
            setTrackHint(DIALOG_PERMISSION_DENIED_HINT, { isError: true });
            console.error("[music-player] dialog.open permission missing", {
                code: bridgeError.code,
                message: bridgeError.message
            });
            return true;
        }

        setTrackHint(DIALOG_OPEN_FAILED_HINT, { isError: true });
        console.warn("[music-player] bridge dialog failed", {
            code: bridgeError.code,
            message: bridgeError.message,
            error
        });
        return true;
    }
}

function setupKernelForwardRelay() {
    window.addEventListener("chips:plugin-init", (event) => {
        const customEvent = event;
        consumeForwardPayload(customEvent.detail).catch((error) => {
            console.warn("[music-player] plugin-init relay failed", error);
        });
    });

    const bridge = getBridge();
    if (!bridge || typeof bridge.on !== "function") {
        return;
    }

    const unsubs = [
        bridge.on("file.forwarded", (payload) => {
            consumeForwardPayload(payload).catch((error) => {
                console.warn("[music-player] file.forwarded relay failed", error);
            });
        }),
        bridge.on("music-player.file-forwarded", (payload) => {
            consumeForwardPayload(payload).catch((error) => {
                console.warn("[music-player] legacy relay failed", error);
            });
        })
    ];

    window.addEventListener("beforeunload", () => {
        unsubs.forEach((unsubscribe) => {
            if (typeof unsubscribe === "function") {
                unsubscribe();
            }
        });
    });
}

function setupWindowDropRelay() {
    const readDropData = (dataTransfer, type) => {
        if (!dataTransfer || typeof dataTransfer.getData !== "function") {
            return "";
        }

        try {
            const value = dataTransfer.getData(type);
            return typeof value === "string" ? value : "";
        } catch {
            return "";
        }
    };

    const extractFilesFromItems = (items) => {
        if (!items) {
            return [];
        }

        const files = [];
        for (const item of items) {
            if (!item || typeof item.getAsFile !== "function") {
                continue;
            }

            const file = item.getAsFile();
            if (file) {
                files.push(file);
            }
        }

        return files;
    };

    const preventDefaults = (event) => {
        event.preventDefault();
        event.stopPropagation();
    };

    window.addEventListener("dragenter", preventDefaults);
    window.addEventListener("dragover", preventDefaults);
    window.addEventListener("dragleave", preventDefaults);
    window.addEventListener("drop", (event) => {
        preventDefaults(event);

        const dataTransfer = event.dataTransfer;
        if (!dataTransfer) {
            return;
        }

        const dataTransferFiles = dataTransfer.files ? Array.from(dataTransfer.files) : [];
        const itemFiles = extractFilesFromItems(dataTransfer.items ? Array.from(dataTransfer.items) : []);
        const droppedFiles = dataTransferFiles.length > 0 ? dataTransferFiles : itemFiles;
        const droppedPaths = extractPathsFromDropData({
            files: droppedFiles,
            items: dataTransfer.items ? Array.from(dataTransfer.items) : [],
            uriList: readDropData(dataTransfer, "text/uri-list"),
            plainText: readDropData(dataTransfer, "text/plain"),
            text: readDropData(dataTransfer, "text"),
            downloadUrl: readDropData(dataTransfer, "DownloadURL") || readDropData(dataTransfer, "text/x-moz-url")
        });

        if (droppedPaths.length > 0) {
            consumeForwardPayload({
                paths: droppedPaths,
                source: "drag-drop",
                requestedAt: new Date().toISOString()
            }).catch((error) => {
                console.warn("[music-player] drop relay failed", error);
            });
            return;
        }

        if (droppedFiles.length > 0) {
            handleFiles(droppedFiles).catch((error) => {
                console.warn("[music-player] drop file fallback failed", error);
            });
            return;
        }

        console.warn("[music-player] no valid files found in drop payload");
    });
}

svgcontainer.addEventListener("click", async () => {
    const handledByBridge = await openDialogByBridge();
    if (!handledByBridge) {
        console.warn("[music-player] bridge dialog unavailable");
    }
});

audioPlayer.addEventListener("loadedmetadata", () => {
    endTime.textContent = `-${formatTime(audioPlayer.duration)}`;
    // if (imageLoaded && audioLoaded && lrcLoaded) {
    //     setTimeout(() => {
    //         playBtn.click();
    //     }, 100);
    // } else if (!lrcLoaded && imageLoaded && audioLoaded) {
    //     window.dispatchEvent(new Event("resize"));
    //     setTimeout(() => {
    //         playBtn.click();
    //     }, 100);
    // }
    if (audioLoaded) {
        if (!lrcLoaded) {
            width = 325;
            height = 437;
            // window.dispatchEvent(new Event("resize"));
            // mainDiv.style.marginLeft = "0";
        }
        playBtn.click();
    } else {
        alert("请选择音频文件");
    }
});

audioFileInput.addEventListener("change", async (event) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;
    await handleFiles(Array.from(files));
});

setupKernelForwardRelay();
setupWindowDropRelay();
restoreTrackHint();

function processLrcText(text) {
    enableLyric();
    lrcData = text;
    let parsedData = parseLrc(lrcData);
    lyrics = parsedData.lyrics;
    allTimes = parsedData.allTimes;

    lyricsElement = document.querySelector(".lyrics");
    lyricsElement.innerHTML = "";

    for (let i = 0; i < lyrics.length; i++) {
        lyricsElement.appendChild(lyrics[i].ele);
    }

    UpdateLyricsLayout(0, lyrics, 0);
    for (let i = 0; i < lyrics.length; i++) {
        lyrics[i].ele.style.transition = "all 0.7s cubic-bezier(.19,.11,0,1)";
    }
    lrcLoaded = true;
}

function decodeBuffer(buffer) {
    const encodings = ['utf-8', 'gbk', 'big5', 'shift_jis'];
    for (const encoding of encodings) {
        try {
            const decoder = new TextDecoder(encoding, { fatal: true });
            return decoder.decode(new Uint8Array(buffer));
        } catch (e) { continue; }
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(buffer));
}

function disableLyric() {
    rightContent.style.display = "none";
    leftContent.style.paddingLeft = "none";
}

function enableLyric() {
    rightContent.style.display = "";
    leftContent.style.paddingLeft = "";
}

function fetchLrcFile(filename) {
    return new Promise((resolve, reject) => {
        const lrcFileUrl = `${filename}`;
        fetch(lrcFileUrl)
            .then(response => {
                if (response.ok) {
                    return response.text();
                } else {
                    reject("No such lrc file");
                    disableLyric();
                }
            })
            .then(lrcData => resolve(lrcData))
            .catch(error => reject(error));
    });
}

audioPlayer.addEventListener("timeupdate", () => {
    if (audioPlayer.duration) {
        process.style.width = `${(audioPlayer.currentTime / audioPlayer.duration) * 100}%`;
        startTime.textContent = formatTime(audioPlayer.currentTime);
        endTime.textContent = `-${formatTime(audioPlayer.duration - audioPlayer.currentTime)}`;
        // 歌词触发计算
        const cTime = audioPlayer.currentTime;

        let lList = [];
        for (let i = 0; i < lyrics.length; i++) {
            if (cTime >= lyrics[i].time) {
                lList.push(lyrics[i]);
            }
        }
        if (lList.length === 0) return;
        if (lastLyric !== lList.length - 1) {

            UpdateLyricsLayout(lList.length - 1, lyrics, 1);
            console.log(lList[lList.length - 1].text);

            lastLyric = lList.length - 1
        }

    }
});

progressBar.addEventListener("mousedown", (event) => {
    if (Number.isNaN(audioPlayer.duration)) {
        return;
    }
    isDragging = true;
    updateProgress(event);
});

document.addEventListener("mousemove", (event) => {
    if (isDragging) {
        updateProgress(event);
    }
});

document.addEventListener("mouseup", () => {
    isDragging = false;
});

playBtn.addEventListener("click", () => {
    if (Number.isNaN(audioPlayer.duration)) {
        return;
    }
    playing = true;
    audioPlayer.play();
    pauseBtn.style.display = "block";
    playBtn.style.display = "none";
});

pauseBtn.addEventListener("click", () => {
    playing = false;
    audioPlayer.pause();
    pauseBtn.style.display = "none";
    playBtn.style.display = "block";
});

function updateProgress(event) {
    const rect = progressBar.getBoundingClientRect();
    const clickPosition = event.clientX - rect.left;
    const progressBarWidth = rect.width;
    const percentage = (clickPosition / progressBarWidth) * 100;
    process.style.width = `${percentage}%`;
    audioPlayer.currentTime = (percentage / 100) * audioPlayer.duration;

    if (!playing) {
        playBtn.click();
    }
}

function formatTime(time) {
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
}

function parseLrc(lrcText) {
    const lines = lrcText.trim().split('\n');
    const lrcArray = [];
    const allTimes = [];

    lines.forEach(line => {
        const timeMatch = line.match(/\[(\d{2}):(\d{2})(?:\.(\d{2,3}))?\]/);

        if (timeMatch) {
            const minutes = parseInt(timeMatch[1], 10);
            const seconds = parseInt(timeMatch[2], 10);
            const milliseconds = timeMatch[3] ? parseInt(timeMatch[3], 10) : 0;

            const text = line.replace(timeMatch[0], '').trim();

            const timeInSeconds = minutes * 60 + seconds + milliseconds / 1000;

            allTimes.push(timeInSeconds);

            const div = document.createElement('div');
            div.className = 'item';
            const p = document.createElement('p');
            p.textContent = text;
            div.appendChild(p);
            if (text) {
                lrcArray.push({ time: timeInSeconds, text, ele: div });
            }
        }
    });

    //mainDivScalePosition(width, height);

    return {
        lyrics: lrcArray,
        allTimes: allTimes
    };
}
/*
function updateLyrics() {
    if (!playing) return;

    const currentTime = audioPlayer.currentTime;
    const lyricLines = lyricsElement.querySelectorAll('*');
    if (called) {
        lyricsElement.style.transition = "all 1s cubic-bezier(0.25, 0.8, 0.25, 1)";
    } else {
        centerActiveLine(lyricLines[0]);
    }
    let activeIndex = -1;

    for (let i = 0; i < lyrics.length; i++) {
        if (currentTime >= lyrics[i].time) {
            activeIndex = i;
        } else {
            break;
        }
    }

    lyricLines.forEach((line, index) => {
        const distance = Math.abs(activeIndex - index);
        const thisTime = allTimes[activeIndex];

        if (distance > 8) {
            line.style.visibility = "hidden";
            return;
        }

        if (index === activeIndex) {
            applyActiveLineStyle(line, index, lyricLines, thisTime);
        } else {
            applyNearbyLineStyle(line, distance);
        }
    });

    if (activeIndex >= 0) {
        requestAnimationFrame(() => {
            setTimeout(() => {
                centerActiveLine(lyricLines[activeIndex]);
            }, 120);
        });
    }

    requestAnimationFrame(updateLyrics);
}

function applyActiveLineStyle(line, index, allLines, thisTime) {
    void line.offsetWidth;
    setTimeout(() => {
        line.classList.add("highlight");
        line.style.filter = "none";
        line.style.marginLeft = "0";
        line.style.visibility = "visible";
        line.style.opacity = "0.6";
        line.style.setProperty("--type-time", `${thisTime / 2}s`);
    }, 300);

    if (!processedLines.has(index)) {
        processedLines.add(index);

        const start = Math.max(0, index - 3);
        const end = Math.min(allLines.length - 1, index + 3);
        const displayingLines = Array.from(allLines).slice(start, end + 1);

        displayingLines.forEach((nline, i) => {
            setTimeout(() => {
                nline.style.marginTop = `${line.clientHeight}px`;

                setTimeout(() => {
                    nline.style.marginTop = "4%";
                }, 250);
            }, i * 75);
        });
    }
}

function applyNearbyLineStyle(line, distance) {
    void line.offsetWidth;
    line.classList.remove("highlight");
    line.style.filter = `blur(${distance * 0.5}px)`;
    line.style.marginLeft = `${distance * 1.25}px`;
    line.style.opacity = `${0.3 - distance / 100}`;
    line.style.visibility = "visible";
}

function centerActiveLine(activeLine) {
    if (!activeLine) return;
    if (!called) called = true;

    const container = document.querySelector(".lyricscontainer");
    const containerHeight = container.clientHeight;
    const activeLineOffset = activeLine.offsetTop;
    const offset = (containerHeight / 2) - activeLineOffset - (0.1 * containerHeight);

    lyricsElement.style.transform = `translateY(${offset}px)`;
}
*/
audioPlayer.addEventListener('play', () => {
    //requestAnimationFrame(updateLyrics);
});
/*
window.addEventListener('resize', () => {
    lyricsElement.classList.add("noTransition");
    updateLyrics();
    lyricsElement.classList.remove("noTransition");
});

updateLyrics();
*/
function getDominantColors(imageData, colorCount = 4, minColorDistance = 60) {
    const pixels = imageData.data;
    const { width, height } = imageData;
    const regionColors = [];
    const dominantColors = [];

    const halfWidth = Math.floor(width / 2);
    const halfHeight = Math.floor(height / 2);
    const step = 5;

    const regions = [
        { x1: 0, y1: 0, x2: halfWidth, y2: halfHeight },
        { x1: halfWidth, y1: 0, x2: width, y2: halfHeight },
        { x1: 0, y1: halfHeight, x2: halfWidth, y2: height },
        { x1: halfWidth, y1: halfHeight, x2: width, y2: height }
    ];

    regions.forEach(region => {
        let totalR = 0, totalG = 0, totalB = 0, pixelCount = 0;
        for (let y = region.y1; y < region.y2; y += step) {
            for (let x = region.x1; x < region.x2; x += step) {
                const i = (y * width + x) * 4;
                totalR += pixels[i]; totalG += pixels[i + 1]; totalB += pixels[i + 2];
                pixelCount++;
            }
        }
        if (pixelCount > 0) {
            regionColors.push([Math.round(totalR / pixelCount), Math.round(totalG / pixelCount), Math.round(totalB / pixelCount)]);
        }
    });

    regionColors.forEach(([r, g, b]) => {
        const isUnique = dominantColors.every(([er, eg, eb]) => {
            return Math.sqrt((r - er) ** 2 + (g - eg) ** 2 + (b - eb) ** 2) >= minColorDistance;
        });
        if (isUnique) dominantColors.push([r, g, b]);
    });

    while (dominantColors.length < colorCount) {
        dominantColors.push(dominantColors[dominantColors.length % dominantColors.length] || [128, 128, 128]);
    }

    return dominantColors.map(([r, g, b]) => `rgba(${r},${g},${b},0.8)`);
}

// 定义切片类，处理旋转和绘制 (Made by Gemini)
class Slice {
    constructor(img, index, canvas) {
        this.img = img;
        this.index = index; // 0, 1, 2, 3 对应四个象限
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');

        // 随机初始角度和旋转速度
        this.angle = Math.random() * Math.PI * 2;
        this.velocity = (Math.random() - 0.5) * 0.005; // 旋转速度，控制流动的快慢

        // 放大倍数，确保旋转时不会露出切片边缘
        this.scale = 1.2;
    }

    update() {
        this.angle += this.velocity;
    }

    draw() {
        const { width, height } = this.canvas;
        const ctx = this.ctx;

        // 计算当前切片在画布上的中心点 (2x2 布局)
        const centerX = (this.index % 2 === 0) ? width * 0.25 : width * 0.75;
        const centerY = (this.index < 2) ? height * 0.25 : height * 0.75;

        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.rotate(this.angle);
        ctx.scale(this.scale, this.scale);

        // 从原图中裁切对应的 1/4 区域
        const sw = this.img.width / 2;
        const sh = this.img.height / 2;
        const sx = (this.index % 2) * sw;
        const sy = Math.floor(this.index / 2) * sh;

        // 绘制到画布上，适当偏移中心以重叠融合
        const drawSize = Math.max(width, height) * 0.6;
        ctx.globalAlpha = 0.7; // 增加透明度让颜色叠加更柔和
        ctx.drawImage(this.img, sx, sy, sw, sh, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
        ctx.restore();
    }
}

let animationId = null;
let slices = [];

bgImg.onload = () => {
    if (typeof justSvg !== 'undefined') justSvg.style.display = "none";
    svgcontainer.style.background = `url(${bgImg.src})`;
    svgcontainer.style.backgroundSize = "cover";
    svgcontainer.style.backgroundPosition = "center";

    const tempCanvas = document.createElement('canvas');
    const tempCtx = tempCanvas.getContext('2d');
    tempCanvas.width = 100;
    tempCanvas.height = 100 * (bgImg.height / bgImg.width);
    tempCtx.drawImage(bgImg, 0, 0, tempCanvas.width, tempCanvas.height);
    const imageData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);

    let colors = getDominantColors(imageData);
    colors.forEach((col, i) => {
        document.body.style.setProperty(`--color${i + 1}`, col);
        document.body.style.setProperty(`--color${i + 1}-rgba`, col.replace("0.9", "0.3"));
    });

    const fluidCanvas = document.querySelector("canvas.canvas");
    const fCtx = fluidCanvas.getContext('2d');

    const resize = () => {
        fluidCanvas.width = window.innerWidth;
        fluidCanvas.height = window.innerHeight;
    };
    window.onresize = resize;
    resize();

    slices = [0, 1, 2, 3].map(i => new Slice(bgImg, i, fluidCanvas));

    if (animationId) cancelAnimationFrame(animationId);

    function animate() {
        fCtx.clearRect(0, 0, fluidCanvas.width, fluidCanvas.height);
        fCtx.globalCompositeOperation = 'screen';

        slices.forEach(slice => {
            slice.update();
            slice.draw();
        });

        animationId = requestAnimationFrame(animate);
    }

    animate();
};

// 新增的函数

// 动态计算布局的函数
function GetLyricsLayout(now, to, data) {
    let res = 0;
    // 判断滚动方向
    if (to > now) { // 向下滚动
        for (let i = now; i < to; i++) {
            res += data[i].ele.offsetHeight + LINE_HEIGHT;
        }
    } else { // 向上滚动
        for (let i = now; i > to; i--) {
            res -= data[i - 1].ele.offsetHeight + LINE_HEIGHT;
        }
    }

    // 使用偏移值作为初始位置，确保歌词居中或位于正确位置
    return res + LYRICS_OFFSET;
}

function UpdateLyricsLayout(index, data, init = 1) {

    for (let i = 0; i < data.length; i++) {

        if (i === index && init) {
            data[i].ele.style.color = "rgba(255,255,255,1)"

        } else {
            data[i].ele.style.color = "rgba(255,255,255,0.2)"
        }
        data[i].ele.style.filter = `blur(${Math.abs(i - index)}px)`
        const position = GetLyricsLayout(index, i, data);

        let n = (i - index) + 1
        if (n > 10) {
            n = 0
        }
        setTimeout(() => {
            data[i].ele.style.transform = `translateY(${position}px)`;
        }, (n * 70 - n * 10) * init);
    }
}
