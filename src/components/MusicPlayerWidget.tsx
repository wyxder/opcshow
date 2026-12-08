/**
 * 全局背景音乐播放器（xf-music-player 小枫播放器）。
 * - 懒加载挂载到 Layout 根节点，固定在界面左下角；
 * - 移动端收窄面板并上移，避免遮挡底部菜单栏；
 * - 使用自定义「粉色猫耳」主题（customThemeStyle）。
 */
import { useEffect, useRef } from 'react'
import MusicPlayer from 'xf-music-player'
import 'xf-music-player/modules/lyrics'
import 'xf-music-player/modules/themes'
import 'xf-music-player/modules/visualizer'

const customThemeStyle = `/* 填入调试器的“自定义主题样式”，主题名填写 xf-pinkcat-theme。 */
.xf-pinkcat-theme {
  --background-color: #fff7f7;
  --theme-color: #ff929f;
  --text-color: #dd6f83;
  --song-name-color: #ff9fb0;
  --text-deputy-color: #ff8995;
  --text-hover-color: #ef6783;
  --text-hover-color-rgb: 239, 103, 131;
  --font-size: 12px;
  --control-box-height: 128px;
  --player-mengecut-btn-width: 22px;
  --theme-text-shadow-color: none;
  --white-text-shadow-color: none;
  --audio-gradient: linear-gradient(90deg, #ffbacb, #ff92aa);
  --player-control-shadow-color: 0 2px 8px #ffb1c566;
  --playlist-control-shadow-color: 0 5px 14px #ffb1c544;
  --notes-color-1: #ffd8e1;
  --notes-color-2: #ffe5ea;
  --notes-color-3: #ffc6d4;
  font-family: "Microsoft YaHei", sans-serif;
}
.xf-pinkcat-theme .music-player-box {
  isolation: isolate;
  overflow: visible;
  border-radius: 0 9px 9px 0;
}
/* 保持装饰原图比例；下半部藏在面板后，只露出上方的猫耳。 */
.xf-pinkcat-theme .music-player-box::before {
  content: "";
  position: absolute;
  left: 0;
  top: -40px;
  width: calc(100% - var(--player-mengecut-btn-width));
  aspect-ratio: 528 / 155;
  background: url("https://e3f49eaa46b57.cdn.sohucs.com/2026/10/9/15/35/MTAwMTMxXzE3OTE1MzEzMzYwMjg=.png") center / 100% 100% no-repeat;
  pointer-events: none;
  z-index: -1;
}
.xf-pinkcat-theme .music-player-box .control-box {
  --left-box-width: 50px;
  position: relative;
  box-sizing: border-box;
  width: calc(100% - var(--player-mengecut-btn-width));
  height: var(--control-box-height);
  padding: 8px 12px 65px 10px;
  gap: 12px;
  align-items: flex-start;
  border-radius: 0;
  background: linear-gradient(180deg, #fff4f4, #fffdfd);
  box-shadow: inset 0 1px 0 #ffe0e6, var(--player-control-shadow-color);
}
.xf-pinkcat-theme .control-box .left-music-control-box {
  flex: 0 0 50px;
  width: 50px;
  height: 50px;
}
.xf-pinkcat-theme .control-box .left-music-control-box .music-cover-box {
  box-sizing: border-box;
  width: 50px;
  height: 50px;
  border: 3px solid #ffd4df;
  border-radius: 50%;
}
.xf-pinkcat-theme .control-box .right-player-control-box {
  flex: 1;
  min-width: 0;
  width: auto;
  height: 54px;
}
.xf-pinkcat-theme .control-box .right-player-control-box .top-control-box {
  height: 54px;
  justify-content: flex-start;
  gap: 0;
}
.xf-pinkcat-theme .control-box .top-control-box .introduction {
  padding-top: 4px;
  text-align: center;
}
.xf-pinkcat-theme .control-box .top-control-box .introduction .song-name {
  font-size: 18px;
  line-height: 25px;
  font-weight: 800;
  color: #ff9fb0;
}
.xf-pinkcat-theme .control-box .top-control-box .introduction .singer {
  width: 100%;
  margin: 2px 0 0;
  font-size: 16px;
  line-height: 22px;
  font-weight: 700;
  color: #74bdff;
}
.xf-pinkcat-theme .control-box .top-control-box .basic-control-box {
  --control-btn-size: 22px;
  position: absolute;
  bottom: 8px;
  left: 55px;
  right: 45px;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}
.xf-pinkcat-theme .control-box .top-control-box .basic-control-box .basic-control-btn .iconfont {
  font-size: 18px;
  opacity: 1;
  line-height: 22px;
}
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box {
  position: absolute;
  left: 18px;
  right: 42px;
  bottom: 31px;
  height: 22px;
  gap: 9px;
}
.xf-pinkcat-theme .control-box .bottom-control-box .progress-bar-control {
  flex: 1;
  min-width: 0;
  padding: 0;
}
.xf-pinkcat-theme .control-box .bottom-control-box .progress-bar-control .total-audio-progress {
  height: 6px;
  border-radius: 8px;
  background: #d8dce8;
  box-shadow: 0 2px 4px #a9afc633;
}
.xf-pinkcat-theme .control-box .bottom-control-box .progress-bar-control .audio-progress {
  border-radius: inherit;
  background: #ffa7ba;
}
.xf-pinkcat-theme .control-box .bottom-control-box .current-playback-time,
.xf-pinkcat-theme .control-box .bottom-control-box .total-playback-time {
  display: none;
}
.xf-pinkcat-theme .control-box .bottom-control-box .lyric-control {
  position: absolute;
  left: 8px;
  top: 26px;
}
.xf-pinkcat-theme .control-box .bottom-control-box .playlist-btn {
  position: absolute;
  right: -12px;
  top: 26px;
}
.xf-pinkcat-theme .control-box .right-player-control-box li .iconfont {
  color: #ff8995;
}
.xf-pinkcat-theme .control-box .right-player-control-box li:hover .iconfont {
  color: #ed6683;
}
.xf-pinkcat-theme .music-player-box .switching-btn {
  box-sizing: border-box;
  top: 0;
  right: 0;
  height: 128px;
  width: 22px;
  border-radius: 0 9px 9px 0;
  background: #ffc7d4;
  box-shadow: 3px 0 7px #ffc2d080;
}
.xf-pinkcat-theme .music-player-box .switching-btn i {
  color: #ff8494;
  font-size: 20px;
}
.xf-pinkcat-theme .song-list-control {
  width: calc(100% - var(--player-mengecut-btn-width));
  background: #fff8fa;
  border-radius: 0 0 10px 0;
}
.xf-pinkcat-theme .song-list-control .song-item.active::before {
  background: #ffe3ec;
}
.xf-pinkcat-theme .song-list-control .song-author {
  color: #74aee5;
}
.xf-pinkcat-theme .song-list-control .song-item .song-list-info .song-title .song-name,
.xf-pinkcat-theme .song-list-control .song-item.active .song-list-info .song-title .song-name {
  color: #d76582;
}
.xf-pinkcat-theme .song-list-control {
  max-height: max(80px, calc(100dvh - 200px));
}
.xf-pinkcat-theme :focus-visible {
  outline: 2px solid #74bdff;
  outline-offset: 3px;
}
@media (prefers-reduced-motion: reduce) {
  .xf-pinkcat-theme .music-cover-box,
  .xf-pinkcat-theme .musical-notes-item,
  .xf-pinkcat-theme .audio-animation-progress,
  .xf-pinkcat-theme .introduction {
    animation: none !important;
  }
}

/* 歌单使用明确轮廓和较深文字，保持浅粉猫耳风格。 */
.xf-pinkcat-theme .music-player-box {
  bottom: max(var(--box-bottom), 58px);
}
.xf-pinkcat-theme .music-player-box .control-box {
  border: 1px solid #efadc1;
  border-left: 0;
  box-shadow: 0 3px 12px #ae4f7426;
}
.xf-pinkcat-theme .song-list-control {
  box-sizing: border-box;
  border: 1px solid #e9a5ba;
  border-left: 0;
  border-top: 0;
  background: #fff9fb;
  box-shadow: 5px 8px 22px #99496826;
  --scrollbar-size: 5px;
}
.xf-pinkcat-theme .song-list-control .song-list-box {
  padding: 8px;
  gap: 6px;
}
.xf-pinkcat-theme .song-list-control .song-list-box .song-item {
  min-height: 68px;
  height: 68px;
  padding: 9px;
  gap: 10px;
  border-radius: 10px;
  border: 1px solid #f3dce5;
  background: #fff;
}
.xf-pinkcat-theme .song-list-control .song-item.active {
  border-color: #e58eaa;
  background: #ffe5ee;
}
.xf-pinkcat-theme .song-list-control .song-item.active::before {
  background: #ffe5ee;
  border-radius: 9px;
}
.xf-pinkcat-theme .song-list-control .song-item .song-list-info .song-title .song-name,
.xf-pinkcat-theme .song-list-control .song-item.active .song-list-info .song-title .song-name {
  color: #9e365c;
  font-size: 12px;
  font-weight: 700;
}
.xf-pinkcat-theme .song-list-control .song-item .song-list-info .song-title .author-and-duration,
.xf-pinkcat-theme .song-list-control .song-item.active .song-list-info .song-title .author-and-duration,
.xf-pinkcat-theme .song-list-control .song-item .song-time {
  color: #926176;
}
.xf-pinkcat-theme .song-list-control .song-item .song-author {
  color: #376d9f;
}
/* 波形保留官方 Canvas 动画；文字在其上层，避免浅色歌词融入背景。 */
.xf-pinkcat-theme .lyrics-control-box,
.xf-pinkcat-theme .lyrics-control-box.has-audio-visualizer {
  --lyrics-control-box-height: 44px;
  --lyrics-control-box-background-color: #fff1f7;
  height: 44px;
  border-top: 0;
  background: #fff1f7;
  box-shadow: none;
}
.xf-pinkcat-theme .lyrics-control-box:hover {
  height: 44px;
}
.xf-pinkcat-theme .lyrics-control-box .lyrics-waveform-background {
  opacity: .65;
}
.xf-pinkcat-theme .lyrics-control-box .lyric-list .lyric-item {
  --lyric-color: #71314f;
  color: #71314f;
  font-size: 14px;
  font-weight: 700;
  line-height: 44px;
  text-shadow: 0 1px 2px #ffffff, 0 0 5px #ffffff;
}
.xf-pinkcat-theme .fullscreen-lyrics-mask .fullscreen-lyrics-dialog {
  background: #fff7fa;
  border: 1px solid #df9bb3;
  box-shadow: 0 15px 50px #74304f33;
}
.xf-pinkcat-theme .fullscreen-lyrics-mask .fullscreen-lyrics-list .lyric-item {
  color: #785365;
  opacity: 1;
}
.xf-pinkcat-theme .fullscreen-lyrics-mask .fullscreen-lyrics-list .lyric-item.active {
  color: #9e365c;
  background: #ffe0ec;
}
/* 原播放器悬停/拖动时隐藏辅助按钮；紧凑猫耳布局保持按钮固定。 */
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .lyric-control,
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .player-play-mode-btn-control {
  display: flex !important;
  visibility: visible !important;
}
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .current-playback-time,
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .total-playback-time {
  display: none !important;
}
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .progress-bar-control {
  gap: 0;
  padding: 0;
}
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .progress-bar-control .total-audio-progress.has-audio-waveform {
  height: 12px;
  min-height: 12px;
  background: transparent;
  border-radius: 5px;
  box-shadow: none;
}
.xf-pinkcat-theme .control-box .top-control-box .basic-control-box {
  z-index: 3;
}
.xf-pinkcat-theme .control-box .right-player-control-box li .iconfont {
  color: #dc587b;
}
/* 波形不加容器边框；普通/拖动进度只保留细线与小圆点。 */
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .progress-bar-control .total-audio-progress {
  height: 3px;
  background: #f3dce5;
  box-shadow: none;
  border: 0;
}
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .progress-bar-control .total-audio-progress.has-audio-waveform {
  height: 12px;
  min-height: 12px;
  background: transparent;
  box-shadow: none;
  border: 0;
  border-radius: 0;
}
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .progress-bar-control .total-audio-progress.has-audio-waveform::before {
  height: 3px;
  background: #f3dce5;
}
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .progress-bar-control .total-audio-progress.has-audio-waveform > .audio-progress,
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .progress-bar-control .total-audio-progress.has-audio-waveform > .buffer-progress-bar {
  height: 3px;
}
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .progress-bar-control .audio-animation-progress::after {
  width: 6px;
  height: 6px;
  box-shadow: none;
  background: #ef8faa;
}
.xf-pinkcat-theme .lyrics-control-box,
.xf-pinkcat-theme .lyrics-control-box.has-audio-visualizer {
  border: 0;
  box-shadow: none;
}
/* 下排按钮共享中心线：播放控制中心距面板底部 19px。 */
.xf-pinkcat-theme .control-box .top-control-box .basic-control-box {
  height: 22px;
  bottom: 8px;
  margin: 0;
  padding: 0;
  align-items: center;
}
.xf-pinkcat-theme .control-box .top-control-box .basic-control-box .basic-control-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 22px;
  line-height: 1;
}
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .lyric-control,
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .playlist-btn {
  top: 23px;
  height: 22px;
  margin: 0;
  padding: 0;
  align-items: center;
  justify-content: center;
}
.xf-pinkcat-theme .control-box .bottom-control-box .lyric-control .lyric-switch {
  display: block;
  line-height: 1;
}
.xf-pinkcat-theme .control-box .bottom-control-box .lyric-control .lyric-switch .slider::before {
  top: -2px;
  transform: none;
}
.xf-pinkcat-theme .control-box .bottom-control-box .lyric-control .lyric-switch .checkbox-box:checked + .slider::before {
  transform: translateX(calc(var(--switch_width) - var(--switch_height)));
}
.xf-pinkcat-theme .control-box .bottom-control-box .playlist-btn .iconfont {
  display: block;
  line-height: 22px;
}
/* 主面板不用描边，以低透明度阴影衔接侧边按钮。 */
.xf-pinkcat-theme .music-player-box .control-box {
  border: 0;
  box-shadow: 0 3px 12px rgba(174, 79, 116, .08);
}
.xf-pinkcat-theme .music-player-box .switching-btn {
  box-shadow: 3px 2px 10px rgba(174, 79, 116, .08);
}
.xf-pinkcat-theme .song-list-control {
  border: 0;
  box-shadow: 4px 8px 18px rgba(153, 73, 104, .09);
}
/* 放大下排图标并上移，辅助按钮与播放按钮共用中心线。 */
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box {
  bottom: 36px;
}
.xf-pinkcat-theme .control-box .top-control-box .basic-control-box {
  --control-btn-size: 26px;
  height: 26px;
  bottom: 10px;
}
.xf-pinkcat-theme .control-box .top-control-box .basic-control-box .basic-control-btn {
  width: 26px;
  height: 26px;
}
.xf-pinkcat-theme .control-box .top-control-box .basic-control-box .basic-control-btn .iconfont {
  font-size: 22px;
  line-height: 26px;
}
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .lyric-control,
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .playlist-btn {
  top: 22px;
  height: 26px;
}
.xf-pinkcat-theme .control-box .bottom-control-box .lyric-control .lyric-switch {
  font-size: 14px;
}
.xf-pinkcat-theme .control-box .bottom-control-box .playlist-btn .iconfont {
  font-size: 20px !important;
  line-height: 26px;
}
.xf-pinkcat-theme .control-box .bottom-control-box .volume-toggle-btn .iconfont,
.xf-pinkcat-theme .control-box .bottom-control-box .player-play-mode-btn-control .iconfont {
  font-size: 14px;
}
/* 同一组五等分列：两侧辅助按钮各占一列，中间三列使用原播放按钮。 */
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box {
  left: 18px;
  right: 18px;
  bottom: 39px;
}
.xf-pinkcat-theme .control-box .top-control-box .basic-control-box {
  left: calc(18px + (100% - 36px) / 5);
  right: calc(18px + (100% - 36px) / 5);
  bottom: 8px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  justify-items: center;
  gap: 0;
}
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .lyric-control {
  left: 0;
  top: 27px;
  width: 20%;
  height: 26px;
}
.xf-pinkcat-theme .control-box .right-player-control-box .bottom-control-box .playlist-btn {
  right: 0;
  top: 27px;
  width: 20%;
  height: 26px;
}

/* =============================================================================
   歌词动效增强：全屏歌词弹窗当前行「流光 + 发光 + 弹入」；底部歌词栏当前行「发光脉冲」
   ========================================================================== */
@keyframes xfLyricPulse {
  0%, 100% { text-shadow: 0 0 8px rgba(255, 150, 175, .55), 0 0 15px rgba(255, 205, 220, .5); }
  50% { text-shadow: 0 0 15px rgba(255, 80, 120, .95), 0 0 28px rgba(255, 150, 180, .85); }
}
@keyframes xfLyricSweep {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
@keyframes xfLyricRise {
  0% { transform: translateY(7px) scale(.95); opacity: .15; }
  100% { transform: translateY(0) scale(1); opacity: 1; }
}

/* 全屏歌词弹窗：当前行浅粉流光背景 + 粉色发光 + 弹入 */
.xf-pinkcat-theme .fullscreen-lyrics-mask .fullscreen-lyrics-list .lyric-item.active {
  color: #ff4f7d !important;
  font-weight: 800 !important;
  border-radius: 10px;
  background-image: linear-gradient(90deg, #ffe0ec 0%, #fff5f8 25%, #ffe0ec 50%, #fff5f8 75%, #ffe0ec 100%);
  background-size: 200% 100%;
  animation: xfLyricSweep 3.2s linear infinite, xfLyricPulse 1.8s ease-in-out infinite, xfLyricRise .35s cubic-bezier(.22, 1, .36, 1);
  will-change: transform, background-position;
}

/* 底部歌词栏：当前行粉色发光脉冲 + 加粗 */
.xf-pinkcat-theme .lyrics-control-box .lyric-list .lyric-item.active,
.xf-pinkcat-theme .lyrics-control-box .lyric-list .lyric-item.current {
  color: #ff3f70 !important;
  font-weight: 800 !important;
  letter-spacing: .01em;
  animation: xfLyricPulse 1.6s ease-in-out infinite;
}

@media (prefers-reduced-motion: reduce) {
  .xf-pinkcat-theme .fullscreen-lyrics-mask .fullscreen-lyrics-list .lyric-item.active,
  .xf-pinkcat-theme .lyrics-control-box .lyric-list .lyric-item.active,
  .xf-pinkcat-theme .lyrics-control-box .lyric-list .lyric-item.current {
    animation: none !important;
  }
}

/* ===== 音符 🎵 漂浮特效 ===== */
@keyframes xfNoteFloat {
  0% { opacity: 0; transform: translateY(6px) rotate(-12deg) scale(.6); }
  20% { opacity: 1; }
  60% { opacity: .9; }
  100% { opacity: 0; transform: translateY(-26px) rotate(14deg) scale(1.15); }
}
/* 底部歌词栏当前行：右上音符跳动（全屏弹窗按需求不再加音符） */
.xf-pinkcat-theme .lyrics-control-box .lyric-list .lyric-item.active,
.xf-pinkcat-theme .lyrics-control-box .lyric-list .lyric-item.current { position: relative; }
.xf-pinkcat-theme .lyrics-control-box .lyric-list .lyric-item.active::after,
.xf-pinkcat-theme .lyrics-control-box .lyric-list .lyric-item.current::after {
  position: absolute;
  right: -16px;
  top: -8px;
  font-size: 12px;
  content: "♪";
  color: #ff4f7d;
  pointer-events: none;
  animation: xfNoteFloat 2s ease-in-out infinite;
  text-shadow: 0 0 6px rgba(255, 120, 150, .8);
}
/* 移动端：面板底部抬到菜单栏（约 60px）之上 */
@media (max-width: 1023px) {
  .xf-pinkcat-theme .music-player-box {
    bottom: calc(96px + env(safe-area-inset-bottom, 0px)) !important;
  }
}
/* 桌面端：组件在页面滚到底部时会给歌词栏加 .is-page-bottom-hidden 并滑出视野，这里强制保持可见 */
@media (min-width: 769px) {
  .xf-pinkcat-theme .lyrics-control-box.is-page-bottom-hidden {
    transform: translateZ(0) !important;
    pointer-events: auto !important;
  }
}
/* 桌面端悬浮窗支持上下拖动；按钮区域保持手型光标 */
@media (min-width: 1024px) {
  .xf-pinkcat-theme .music-player-box { cursor: grab; }
  .xf-pinkcat-theme .music-player-box:active { cursor: grabbing; }
  .xf-pinkcat-theme .music-player-box button,
  .xf-pinkcat-theme .music-player-box .lyrics-control-box,
  .xf-pinkcat-theme .music-player-box .song-item { cursor: pointer; }
}
/* 移动端（含平板）不显示底部歌词栏，并收起为其预留的底部内边距 */
@media (max-width: 768px) {
  .xf-pinkcat-theme .lyrics-control-box,
  .xf-pinkcat-theme .lyrics-control-box.has-audio-visualizer,
  .xf-pinkcat-theme .lyrics-control-box.is-page-bottom-hidden {
    display: none !important;
  }
  .xf-pinkcat-theme .music-player-box .control-box {
    padding-bottom: 12px !important;
  }
}
@media (prefers-reduced-motion: reduce) {
  .xf-pinkcat-theme .lyrics-control-box .lyric-list .lyric-item.active::after,
  .xf-pinkcat-theme .lyrics-control-box .lyric-list .lyric-item.current::after {
    animation: none !important;
  }
}`

const PLAYER_OFFSET_KEY = 'wyx.music-player-bottom-offset'
const OVERRIDE_CSS = [
  'img{-webkit-user-drag:none !important;user-select:none !important;}',
  '.music-player-box,.control-box{pointer-events:auto !important;}',
  'button,.basic-control-btn,.switching-btn,.playlist-btn,.lyric-control{pointer-events:auto !important;}',
  '@media (min-width:769px){.lyrics-control-box.is-page-bottom-hidden{transform:translateZ(0) !important;pointer-events:auto !important;}}',
  '@media (max-width:768px){.lyrics-control-box,.lyrics-control-box.is-page-bottom-hidden{display:none !important;}.music-player-box .control-box{padding-bottom:12px !important;}}',
].join('\n')

function isDesktopLayout() {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
}

function clampPlayerOffset(value: number) {
  const max = Math.max(0, window.innerHeight - 260)
  return Math.min(Math.max(0, Math.round(value)), max)
}

function readPlayerOffset() {
  try {
    const parsed = Number(window.localStorage.getItem(PLAYER_OFFSET_KEY))
    return Number.isFinite(parsed) ? clampPlayerOffset(parsed) : 0
  } catch {
    return 0
  }
}

function savePlayerOffset(value: number) {
  try {
    window.localStorage.setItem(PLAYER_OFFSET_KEY, String(value))
  } catch {
    // 隐私模式下 localStorage 不可写，拖动仍然生效，只是不持久化。
  }
}

/** 给悬浮播放器加上下拖动能力；移动超过 6px 才视为拖动，避免误伤按钮点击。 */
function attachVerticalDrag(host: HTMLElement, onCommit: (offset: number) => void) {
  let pointerId: number | null = null
  let startY = 0
  let startOffset = 0
  let dragging = false

  const currentOffset = () => {
    const value = Number.parseFloat(host.style.bottom)
    return Number.isFinite(value) ? value : 0
  }
  const applyOffset = (value: number) => {
    host.style.setProperty('bottom', `${clampPlayerOffset(value)}px`, 'important')
  }
  const onPointerDown = (event: PointerEvent) => {
    if (!isDesktopLayout() || event.button !== 0) return
    pointerId = event.pointerId
    startY = event.clientY
    startOffset = currentOffset()
    dragging = false
    // 监听 window 而不是依赖 host 的 pointer capture：shadow DOM 内部的重渲染不会中断拖动。
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
  }
  const onPointerMove = (event: PointerEvent) => {
    if (pointerId !== event.pointerId) return
    const delta = event.clientY - startY
    if (!dragging && Math.abs(delta) < 6) return
    dragging = true
    applyOffset(startOffset - delta)
  }
  const finish = (event: PointerEvent) => {
    if (pointerId !== event.pointerId) return
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', finish)
    window.removeEventListener('pointercancel', finish)
    pointerId = null
    if (dragging) {
      // 拖动结束后吞掉本次 click，防止松手时误触播放/歌词按钮。
      const suppressClick = (clickEvent: MouseEvent) => {
        clickEvent.preventDefault()
        clickEvent.stopPropagation()
      }
      host.addEventListener('click', suppressClick, true)
      window.setTimeout(() => host.removeEventListener('click', suppressClick, true), 0)
      onCommit(currentOffset())
    }
    dragging = false
  }
  // 播放器封面是图片，按住拖动会触发浏览器原生拖影并吞掉后续 pointermove。
  // dragstart 在 shadow DOM 中不会冒泡到 host，因此在 window 捕获阶段按 composedPath 精确拦截。
  const preventNativeDrag = (event: DragEvent) => {
    if (event.composedPath().includes(host)) event.preventDefault()
  }
  host.addEventListener('pointerdown', onPointerDown, true)
  window.addEventListener('dragstart', preventNativeDrag, true)
  return () => {
    host.removeEventListener('pointerdown', onPointerDown, true)
    window.removeEventListener('dragstart', preventNativeDrag, true)
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', finish)
    window.removeEventListener('pointercancel', finish)
  }
}

export default function MusicPlayerWidget() {
  const rootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!rootRef.current) return
    const mobile = window.matchMedia('(max-width: 640px)').matches
    const narrow = window.matchMedia('(max-width: 380px)').matches
    const width = narrow ? '224px' : mobile ? '248px' : '288px'
    let player: MusicPlayer | null = null
    let detachDrag: (() => void) | null = null
    let detachResize: (() => void) | null = null
    let detachObserver: (() => void) | null = null
    let detachLyricsKeep: (() => void) | null = null
    let detachLyricsTimer: (() => void) | null = null
    try {
      player = new MusicPlayer({
        tagName: 'xf-music-player',
        mountElement: rootRef.current,
        language: 'zh',
        isMonitoring: false,
        attributes: {
          theme: 'xf-original-theme',
          customThemeName: 'xf-pinkcat-theme',
          customThemeStyle,
          playerWidth: width,
          bottom: mobile ? 'calc(96px + env(safe-area-inset-bottom, 0px))' : '16px',
          isAutoPopup: mobile ? false : true,
          audioVisualizer: true,
          mode: 'cloud',
          apiUrl: 'https://music.api.xfyun.club/api/v1/music/top?platform=netease&topId=3778678',
        },
        hooks: {
          afterRender: (el) => {
            const host = el
            const applyLayout = (offset: number) => {
              host.style.setProperty('left', window.matchMedia('(max-width: 640px)').matches ? '6px' : '12px', 'important')
              // 移动端不保留桌面拖动位置；桌面端恢复上次拖动后的高度。
              host.style.setProperty('bottom', `${isDesktopLayout() ? clampPlayerOffset(offset) : 0}px`, 'important')
            }
            // 强制停在界面左下角（inline !important 优先于组件默认定位）
            host.style.setProperty('position', 'fixed', 'important')
            host.style.setProperty('right', 'auto', 'important')
            host.style.setProperty('top', 'auto', 'important')
            host.style.setProperty('z-index', '100', 'important')
            // wrapper 设了 pointer-events:none，这里显式恢复宿主可点击，避免播放按钮点不动
            host.style.setProperty('pointer-events', 'auto', 'important')
            applyLayout(readPlayerOffset())
            detachDrag = attachVerticalDrag(host, savePlayerOffset)
            const onResize = () => applyLayout(readPlayerOffset())
            window.addEventListener('resize', onResize)
            detachResize = () => window.removeEventListener('resize', onResize)
            // 歌词栏位于 <music-player-box> 的嵌套 shadow root 里，必须同时注入两层：
            // 1) 桌面端页面滚到底部时保持歌词栏可见；
            // 2) 移动端（<=768px）隐藏底部歌词栏并收起预留内边距。
            const injectInto = (root: ShadowRoot) => {
              // 封面图片默认可原生拖拽，会吞掉后续 pointermove，导致悬浮窗只能移动一小段。
              root.querySelectorAll<HTMLElement>('img,[draggable]').forEach((node) => {
                if (node.draggable) node.draggable = false
              })
              if (root.querySelector('style[data-wyx-music-overrides]')) return
              const style = document.createElement('style')
              style.setAttribute('data-wyx-music-overrides', '')
              style.textContent = OVERRIDE_CSS
              root.appendChild(style)
            }
            const inject = () => {
              if (host.shadowRoot) injectInto(host.shadowRoot)
              const nested = host.shadowRoot?.querySelector('music-player-box') as HTMLElement | null
              if (nested?.shadowRoot) injectInto(nested.shadowRoot)
            }
            const ensureNested = () => {
              const nested = host.shadowRoot?.querySelector('music-player-box') as HTMLElement | null
              if (!nested?.shadowRoot) return false
              injectInto(nested.shadowRoot)
              return true
            }
            inject()
            if (!ensureNested() && host.shadowRoot) {
              const observer = new MutationObserver(() => {
                if (ensureNested()) observer.disconnect()
              })
              observer.observe(host.shadowRoot, { childList: true, subtree: true })
              detachObserver = () => observer.disconnect()
            }
            window.setTimeout(inject, 400)
            window.setTimeout(inject, 1500)
            // 音频波浪是否渲染由歌词模块的 isPageBottomHidden 决定：滚到底部时组件会把该状态
            // 置为 true，导致 waveform 节点不再渲染。桌面端强制该状态恒为 false，波浪与平时一致；
            // class 仍会被组件切回，下面的 MutationObserver 负责剥离，保证歌词栏不滑出。
            if (isDesktopLayout() && !Object.prototype.hasOwnProperty.call(host, 'wyxLyricsBottomGuard')) {
              Object.defineProperty(host, 'wyxLyricsBottomGuard', { value: true, configurable: true })
              Object.defineProperty(host, 'isPageBottomLyricsHidden', {
                configurable: true,
                get: () => false,
                set: () => {},
              })
            }
            // 桌面端：滚到页面底部时组件会给歌词栏加 is-page-bottom-hidden（滑出/半隐藏渲染，
            // 导致音频波浪消失）。持续剥离该 class，让歌词栏保持正常状态，波浪与之前一致。
            if (isDesktopLayout()) {
              let keepTries = 0
              const attachKeep = () => {
                const nested = host.shadowRoot?.querySelector('music-player-box') as HTMLElement | null
                const targetRoot = nested?.shadowRoot || host.shadowRoot
                if (!targetRoot || !targetRoot.querySelector('.lyrics-control-box')) return false
                const strip = (el: Element) => el.classList.remove('is-page-bottom-hidden')
                targetRoot.querySelectorAll('.lyrics-control-box').forEach(strip)
                if (!targetRoot.querySelector('style[data-wyx-lyrics-keep]')) {
                  const guard = document.createElement('style')
                  guard.setAttribute('data-wyx-lyrics-keep', '')
                  guard.textContent = '.lyrics-control-box.is-page-bottom-hidden{transform:translateZ(0) !important;pointer-events:auto !important;}'
                  targetRoot.appendChild(guard)
                  const mo = new MutationObserver((muts) => {
                    for (const m of muts) {
                      if (m.type === 'attributes' && m.target instanceof Element && m.target.classList.contains('is-page-bottom-hidden')) strip(m.target)
                      else if (m.type === 'childList') targetRoot.querySelectorAll('.lyrics-control-box').forEach(strip)
                    }
                  })
                  mo.observe(targetRoot, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true })
                  detachLyricsKeep = () => mo.disconnect()
                }
                return true
              }
              if (!attachKeep()) {
                const timer = window.setInterval(() => {
                  keepTries += 1
                  if (attachKeep() || keepTries > 20) window.clearInterval(timer)
                }, 300)
                detachLyricsTimer = () => window.clearInterval(timer)
              }
            }
          },
        },
      })
    } catch (err) {
      console.error('音乐播放器初始化失败', err)
    }
    return () => {
      detachDrag?.()
      detachResize?.()
      detachObserver?.()
      detachLyricsKeep?.()
      detachLyricsTimer?.()
      player?.destroy().catch(console.error)
    }
  }, [])

  return <div ref={rootRef} className="app-music-widget" />
}