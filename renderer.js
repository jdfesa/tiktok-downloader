const input = document.getElementById('urlInput');
const btn = document.getElementById('downloadBtn');
const statusDiv = document.getElementById('status');
const successDiv = document.getElementById('successMsg');

btn.addEventListener('click', () => {
    const url = input.value.trim();
    if (!url) return;

    // Reset UI
    successDiv.style.display = 'none';
    statusDiv.innerHTML = '<span class="loader"></span> Processing...';
    btn.disabled = true;

    // Start Process
    window.api.startDownload(url);
});

window.api.onProgress((message) => {
    statusDiv.innerHTML = `<span class="loader"></span> ${message}`;
});

window.api.onComplete((path, size) => {
    statusDiv.innerText = `Done! (${size})`;
    successDiv.style.display = 'block';
    successDiv.innerText = `Saved to: ${path}`;
    btn.disabled = false;
    input.value = '';
});

window.api.onError((err) => {
    statusDiv.innerText = `Error: ${err}`;
    statusDiv.style.color = '#FE2C55';
    btn.disabled = false;
});
