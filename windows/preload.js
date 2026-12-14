const { contextBridge, ipcRenderer } = require('electron');

const hasTitleBarOverlay = process.argv.includes('--neotunes-caption-overlay=1');

function applyDesktopOverlayAttrs() {
  if (!hasTitleBarOverlay || !document?.documentElement) return;
  document.documentElement.setAttribute('data-desktop-overlay', 'true');
  document.documentElement.style.setProperty('--desktop-caption-right', '148px');
  document.documentElement.style.setProperty('--desktop-caption-top', '6px');
  document.documentElement.style.setProperty('--desktop-caption-height', '36px');
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', applyDesktopOverlayAttrs, { once: true });
} else {
  applyDesktopOverlayAttrs();
}

function triggerMediaKey(code) {
  window.dispatchEvent(
    new KeyboardEvent('keydown', {
      code,
      key: code,
      bubbles: true,
      cancelable: true,
    })
  );
}

contextBridge.exposeInMainWorld('neotunesDesktop', {
  isDesktop: true,
  hasTitleBarOverlay,
  captionInsetRight: hasTitleBarOverlay ? 148 : 0,
  platform: process.platform,
  arch: process.arch,
  sendMediaCommand: (cmd) => ipcRenderer.send('desktop:media-command', cmd),
  openLyricsStage: () => ipcRenderer.send('desktop:open-lyrics-stage'),
  notifyPlaybackState: (payload) => ipcRenderer.send('desktop:playback-state', payload),
  notifyTheme: (theme) => ipcRenderer.send('desktop:theme-changed', theme),
  retryConnect: () => ipcRenderer.send('desktop:retry-connect'),
  switchServerMode: (mode) => ipcRenderer.send('desktop:switch-server', mode),
});

ipcRenderer.on('main:media-command', (_event, cmd) => {
  if (cmd === 'play-pause') {
    triggerMediaKey('MediaPlayPause');
  } else if (cmd === 'next') {
    triggerMediaKey('MediaTrackNext');
  } else if (cmd === 'prev') {
    triggerMediaKey('MediaTrackPrevious');
  } else if (cmd === 'toggle-mute') {
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'm', code: 'KeyM', bubbles: true, cancelable: true })
    );
  }
});

window.addEventListener('neotunes:desktop-playback', (ev) => {
  if (ev && ev.detail) {
    ipcRenderer.send('desktop:playback-state', ev.detail);
  }
});
