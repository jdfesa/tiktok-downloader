const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
    startDownload: (url) => ipcRenderer.send('start-download', url),
    onProgress: (callback) => ipcRenderer.on('download-progress', (event, value) => callback(value)),
    onComplete: (callback) => ipcRenderer.on('download-complete', (event, path, size) => callback(path, size)),
    onError: (callback) => ipcRenderer.on('download-error', (event, err) => callback(err))
});
