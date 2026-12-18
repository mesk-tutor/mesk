// Shrinks a photographed question in the browser before it is sent, so a phone photo
// arrives as a readable image instead of several megabytes.
import { config } from './config.js';

function loadImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.onload = () => {
            URL.revokeObjectURL(url);
            resolve(image);
        };
        image.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('image failed to load'));
        };
        image.src = url;
    });
}

export async function shrinkImage(file) {
    const { maxEdge, quality } = config.ai.image;
    try {
        const image = await loadImage(file);
        const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('no canvas context');
        context.drawImage(image, 0, 0, width, height);
        return { dataUrl: canvas.toDataURL('image/jpeg', quality), width, height };
    } catch {
        // If the browser cannot draw it, send the original rather than nothing.
        const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('read failed'));
            reader.readAsDataURL(file);
        });
        return { dataUrl, width: 0, height: 0 };
    }
}
