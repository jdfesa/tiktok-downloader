const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');

let mainWindow;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 900,
        height: 700,
        title: "TikTok Downloader",
        backgroundColor: '#1a1a1a',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            nodeIntegration: false,
            contextIsolation: true
        }
    });

    mainWindow.loadFile('index.html');
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

ipcMain.on('start-download', async (event, videoUrl) => {
    console.log("Starting download process for:", videoUrl);

    // Create a regular window but hide it. 
    // 'offscreen' can be buggy on some systems, so 'show: false' is safer.
    const workerWindow = new BrowserWindow({
        show: false,
        width: 800,
        height: 600,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true
        }
    });

    try {
        console.log("Loading ssstik.io...");
        mainWindow.webContents.send('download-progress', 'Connecting to server...');

        // Add timeout to prevent indefinite hanging
        await workerWindow.loadURL('https://ssstik.io/en-1', { timeout: 15000 });

        console.log("Page loaded. Injecting script...");
        mainWindow.webContents.send('download-progress', 'Processing video...');

        // Automation Script
        const downloadLink = await workerWindow.webContents.executeJavaScript(`
            new Promise((resolve, reject) => {
                const input = document.getElementById('main_page_text');
                if (!input) return reject("Input not found (Site layout changed?)");
                
                input.value = '${videoUrl}';
                
                const btn = document.querySelector('button[type="submit"]') || document.getElementById('submit');
                if (btn) {
                    btn.click();
                } else {
                    return reject("Download button not found");
                }

                let attempts = 0;
                const interval = setInterval(() => {
                    attempts++;
                    if (attempts > 30) {
                        clearInterval(interval);
                        reject("Timeout: Download link did not appear");
                    }

                    // 1. Check for specific Error Alerts on ssstik
                    const errorAlert = document.querySelector('.alert-danger') || document.querySelector('.is-error');
                    if (errorAlert && errorAlert.innerText.length > 5) {
                        clearInterval(interval);
                        reject("Site Error: " + errorAlert.innerText);
                        return;
                    }
                    
                    // 2. Check for generic "unavailable" text
                    if (document.body.innerText.includes('Video currently unavailable')) {
                        clearInterval(interval);
                        reject("Video currently unavailable (Private or Deleted)");
                        return;
                    }

                    // 3. Find Link
                    const links = Array.from(document.querySelectorAll('a'));
                    // Filter for links that have "Without watermark" text AND a valid href
                    const target = links.find(a => 
                        a.innerText.includes('Without watermark') && 
                        a.href && 
                        a.href.startsWith('http')
                    );
                    
                    if (target) {
                        clearInterval(interval);
                        resolve(target.href);
                    }
                }, 1000);
            });
        `);

        console.log("Found download link:", downloadLink);
        mainWindow.webContents.send('download-progress', 'Link found, starting download...');

        // Verify the link is valid
        if (!downloadLink || typeof downloadLink !== 'string' || !downloadLink.startsWith('http')) {
            throw new Error(`Invalid download link format: ${downloadLink}`);
        }

        mainWindow.webContents.downloadURL(downloadLink);

        // Handle the download item
        mainWindow.webContents.session.once('will-download', (event, item, webContents) => {
            // NEW LOGIC: Generate specific filename
            let filename = `tiktok_${Date.now()}.mp4`; // Fallback

            try {
                const urlObj = new URL(videoUrl);
                const pathParts = urlObj.pathname.split('/');
                // URL format: /@username/video/1234567890
                const username = pathParts[1] ? pathParts[1].replace('@', '') : 'tiktok_user';
                const videoId = pathParts.find(p => /^\d+$/.test(p));

                if (username && videoId) {
                    // Convert TikTok ID to timestamp (High 32 bits = seconds since epoch)
                    const timestamp = Number(BigInt(videoId) >> 32n);
                    const date = new Date(timestamp * 1000);

                    // Format: YYYY-MM-DD_HH-mm-ss
                    const pad = (n) => n.toString().padStart(2, '0');
                    const dateStr = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
                    const timeStr = `${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;

                    filename = `${username}_${dateStr}_${timeStr}.mp4`;
                }
            } catch (err) {
                console.error("Error generating filename:", err);
            }

            const savePath = path.join(app.getPath('downloads'), filename);

            console.log("Saving to:", savePath);
            item.setSavePath(savePath);

            item.on('updated', (event, state) => {
                if (state === 'interrupted') {
                    console.log('Download interrupted');
                } else if (state === 'progressing') {
                    if (item.getTotalBytes()) {
                        const percent = Math.round((item.getReceivedBytes() / item.getTotalBytes()) * 100);
                        const currentMB = (item.getReceivedBytes() / (1024 * 1024)).toFixed(2);
                        const totalMB = (item.getTotalBytes() / (1024 * 1024)).toFixed(2);
                        mainWindow.webContents.send('download-progress', `Downloading: ${percent}% (${currentMB}MB / ${totalMB}MB)`);
                    }
                }
            });

            item.once('done', (event, state) => {
                if (state === 'completed') {
                    console.log("Download complete");
                    const totalMB = (item.getTotalBytes() / (1024 * 1024)).toFixed(2) + ' MB';
                    mainWindow.webContents.send('download-complete', savePath, totalMB);
                } else {
                    console.error("Download failed:", state);
                    mainWindow.webContents.send('download-error', `Download failed: ${state}`);
                }
                // Close worker only after download attempt finishes
                if (!workerWindow.isDestroyed()) workerWindow.close();
            });
        });

    } catch (error) {
        console.error("Process Error:", error);
        mainWindow.webContents.send('download-error', error.toString());
        if (!workerWindow.isDestroyed()) workerWindow.close();
    }
});
