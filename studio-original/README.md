# AI 创作室（拓展功能，默认关闭）

问卷旁边一个独立的页面 `/studio`，两个创作室：

- **Sketch → picture**：在网页画布上画草图（或上传一张纸上画的照片），写一句描述，选风格和“创作自由度”，AI 把它画成完整的图；可以继续用文字改（“Make it night”“Add a rainbow”……），也可以把图做成 5 秒小视频。
- **Idea → music**：弹网页钢琴（鼠标、触屏或电脑键盘 A W S E D F T G Y H U J K）、在鼓机上点节奏或敲鼓垫、对着麦克风哼一段（或上传一段录音），或者直接打音符（`C D E G`、简谱 `1 2 3 5`、`do re mi` 都行）；选乐器、风格、情绪、速度、长度和创作自由度，AI 写出一首 4–16 小节的曲子。生成后可以在钢琴卷帘里点音符增删、改和弦、改鼓点、换乐器、调速度和调号、静音某一轨，也可以用文字让 AI 改（“Happier”“Add a bridge”“Make it longer”……），每次 AI 改动都留一个版本可以切回去。能下载 WAV 和 MIDI（MIDI 可以拿到 GarageBand、MuseScore 里继续编辑）。

界面全英文。只有自部署版能用（Claude 链接版没有服务器，key 不能放进网页）。

## 开关

在 `site/.env` 里加一行，然后重启服务器：

```
STUDIO=on
```

打开后访问 `http://你的地址/studio`。问卷页面上没有入口，需要的话把这个网址单独发给同学。

**不写 `STUDIO` 或写别的值时，这个文件夹里的代码一行都不会加载，也没有 `/studio` 这个地址，问卷的流程和输出跟没有这个功能时完全一样。**（2026-11-01 验证过：关闭时把整个 `studio/` 文件夹拿走服务器照常运行，问卷页面和 `dist/index.html` 逐字节相同；`npm run build` 生成的 `dist/` 加不加这个文件夹都逐字节相同。）想彻底去掉，删除 `studio/` 文件夹即可。

用的是同一个 `SILICONFLOW_API_KEY`，不需要新账号。

| 环境变量 | 默认 | 说明 |
|---|---|---|
| `STUDIO` | 关 | `on` 打开 |
| `STUDIO_VIDEO` | `on` | `off` 隐藏视频选项 |
| `STUDIO_DAILY_IMAGES` | `200` | 全站每天最多出多少张图（含修改），约 8 美元封顶 |
| `STUDIO_DAILY_VIDEOS` | `15` | 全站每天最多做多少个视频，约 4.4 美元封顶 |
| `STUDIO_RATE_LIMIT` | `60` | 每个 IP 每 15 分钟的请求数（全班同一个出口 IP 时可调大） |
| `STUDIO_EDIT_MODEL` | Kontext-pro, Kontext-max | 跟着草图画、改图用的模型（逗号分隔，前一个失败用后一个） |
| `STUDIO_IMAGE_MODEL` | FLUX.2-pro, FLUX.1-dev | 没画草图、或选 “Surprise me” 时用的模型 |
| `STUDIO_VISION_MODEL` | DeepSeek-V4-Flash-Vision-Exp, Qwen3-VL-32B | 看草图、写画图提示词的模型 |
| `STUDIO_TEXT_MODEL` | DeepSeek-V4.1-Flash, DeepSeek-V3.2 | 写曲子、改曲子、翻译修改要求的模型 |

开发时也可以单独跑：`npm run studio`（端口 3100，读同一个 `.env`）。改了 `studio/src/` 里的代码后运行 `npm run build:studio` 重新生成 `studio/dist/studio.html`。

## 它是怎么做的、要多少钱、多快（2026-11-01 用真实接口实测）

**画图**

1. 视觉模型（DeepSeek-V4-Flash-Vision-Exp）先看草图和描述，写出英文画图指令、标题、一句“我保留了什么、做了什么创作选择”的话和视频动作描述。约 3 秒。学生写中文也可以，AI 会翻成英文。
2. 按创作自由度选画法：
   - **Stay close / Balanced**：FLUX.1-Kontext-pro 拿草图当底稿画，构图和形状跟草图一致（Balanced 允许加背景、细节、光线）。约 5 秒，0.04 美元一张。
   - **Surprise me**（或者没画草图只写了字）：FLUX.2-pro 只按 AI 写的描述画，AI 可以重新诠释场景。约 8 秒，0.03 美元一张。
3. 改图：先把修改要求改写成英文编辑指令，再用 Kontext-pro 在原图上改，其他部分保持不变。约 8 秒，0.04 美元。
4. 视频：Wan2.2-I2V 把当前这张图做成 5 秒、960×960 的小动画。约 2.5–3 分钟，0.29 美元一个。视频临时存在服务器系统临时目录，12 小时后自动删除，页面里有下载按钮。

一张图从点 Create 到出现约 9–12 秒，大约 0.04 美元。

**音乐**

SiliconFlow 没有音乐生成模型，所以做法是：AI（DeepSeek-V4.1-Flash）当作曲家，按学生的旋律、鼓点和偏好写出乐谱（速度、调、旋律、每小节和弦、伴奏方式、贝斯方式、鼓点、乐器），浏览器用真实乐器采样把乐谱演奏出来。约 4 秒，每首不到 0.001 美元。乐谱格式有校验，AI 写错时会自动让它重写一次。

- 乐器：钢琴、电钢琴、弦乐、尼龙吉他、马林巴、长笛、萨克斯、八音盒、暖音色 Pad、贝斯用 FluidR3 GM 音色库的真实录音采样（`studio/samples/`，约 3.6 MB，只在用到某个乐器时才下载）；Synth lead 和 8-bit 是浏览器合成的；鼓是合成的。
- 哼唱：在浏览器里做音高检测，把一段旋律切成音符，再按演奏速度对齐到节拍。不需要语音识别，也不上传录音。2026-11-01 用一段合成人声测试，7 个音高和节奏全部识别正确。

## 能做到什么程度（如实说）

- 画图：效果很好，跟着草图画的构图准确，风格统一，没有水印。偶尔 AI 的创作和学生想的不一样，可以用 “Change” 继续改或重新 Create。
- 视频：能做，画面会动（人物眨眼、云飘、镜头推进），但要等 2–3 分钟、每个 0.29 美元，所以设了每日上限，也可以用 `STUDIO_VIDEO=off` 关掉。
- 音乐：旋律、和弦、鼓点、编曲结构都由 AI 写，听起来像用 GarageBand 或 MIDI 做的小样，乐器是真实采样，但**不是录音棚质感，没有人声**，也不像 Suno 那种整首录好的歌。学生最好自己再在卷帘里改改、换换乐器。
- 哼唱识别适合一个人声或一件乐器的单旋律；多人合唱、带伴奏的歌、嘈杂环境识别不好。麦克风只在 https 或 localhost 下能用。
- 如果想要“真乐器录音质感、能带人声”的音乐，需要另外接付费音乐平台（例如 ElevenLabs Music、MiniMax Music、Stable Audio），要新开账号和付费，目前没有接。

## 网络和浏览器

- 用到 Google Fonts（和问卷一样），国内网络下字体可能加载慢，会退回系统字体，不影响功能。
- 生成的图片由服务器下载后直接发给浏览器，学生的浏览器不需要访问 SiliconFlow。
- 电脑和手机都能用；鼓垫、钢琴支持多点触控。Chrome、Edge、Safari 测过布局；音频导出 WAV 需要浏览器支持 OfflineAudioContext（主流浏览器都支持）。

## 文件

```
studio/studio.mjs          服务端：/studio 页面、/api/studio/*（看草图、出图、改图、视频、作曲）、限流和每日上限
studio/build.mjs           打包页面 → studio/dist/studio.html（复用问卷的 styles.css 和小机器人插画，只读不改）
studio/src/main.js         页面框架：首页和两个创作室的切换
studio/src/sketch.js       画布（颜色、粗细、橡皮、撤销、上传照片）、出图、改图、视频
studio/src/music/ui.js     钢琴、鼓机、哼唱、打字输入、偏好、结果页（卷帘、和弦、鼓、音轨、AI 修改、版本、下载）
studio/src/music/score.js  乐谱格式：解析、校验、编曲（和弦→伴奏/贝斯、鼓点）、移调、录音量化、打字音符解析（前后端共用）
studio/src/music/audio.js  Web Audio 引擎：采样乐器、合成音色和鼓、混响、播放、导出 WAV
studio/src/music/pitch.js  哼唱/录音的音高检测和切音符
studio/src/music/midi.js   导出 MIDI
studio/samples/            乐器采样（FluidR3 GM，CC BY 3.0，页面底部有署名）
```

## 声音素材署名

乐器采样来自 FluidR3 GM SoundFont（Frank Wen 等），经 gleitz/midi-js-soundfonts 预渲染，按 Creative Commons Attribution 3.0 许可使用：https://creativecommons.org/licenses/by/3.0/

