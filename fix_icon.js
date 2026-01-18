const Jimp = require('jimp');

async function processIcon() {
    try {
        const image = await Jimp.read('icon.png');
        const size = image.bitmap.width; // Assuming square

        // Create a mask for rounded corners (squircle-like)
        const radius = size * 0.22; // Standard approx for macOS icons

        // Create a new image for the mask
        const mask = new Jimp(size, size, 0x00000000);

        // We can't draw complex shapes easily with basic Jimp without plugins, 
        // but we can scan and manipulate pixels or use the 'mask' function if we had a mask image.
        // Instead, let's just loop through pixels and make corners transparent directly.
        // Use a simple circle rounding logic for corners.

        image.scan(0, 0, size, size, function (x, y, idx) {
            // Check if pixel is in one of the 4 corners
            const r = radius;
            let dist = 0;
            let chrome = false;

            if (x < r && y < r) { // Top-Left
                dist = Math.sqrt(Math.pow(x - r, 2) + Math.pow(y - r, 2));
                if (dist > r) chrome = true;
            } else if (x > size - r && y < r) { // Top-Right
                dist = Math.sqrt(Math.pow(x - (size - r), 2) + Math.pow(y - r, 2));
                if (dist > r) chrome = true;
            } else if (x < r && y > size - r) { // Bottom-Left
                dist = Math.sqrt(Math.pow(x - r, 2) + Math.pow(y - (size - r), 2));
                if (dist > r) chrome = true;
            } else if (x > size - r && y > size - r) { // Bottom-Right
                dist = Math.sqrt(Math.pow(x - (size - r), 2) + Math.pow(y - (size - r), 2));
                if (dist > r) chrome = true;
            }

            if (chrome) {
                this.bitmap.data[idx + 3] = 0; // Set alpha to 0
            }
        });

        await image.writeAsync('icon_fixed.png');
        console.log('Icon processed: icon_fixed.png');

    } catch (err) {
        console.error(err);
    }
}

processIcon();
