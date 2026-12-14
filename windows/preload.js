const { contextBridge, ipcRenderer } = require('electron');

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
  platform: process.platform,
  arch: process.arch,
  sendMediaCommand: (cmd) => ipcRenderer.send('desktop:media-command', cmd),
  openLyricsStage: () => ipcRenderer.send('desktop:open-lyrics-stage'),
  notifyPlaybackState: (payload) => ipcRenderer.send('desktop:playback-state', payload),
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
