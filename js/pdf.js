// Turns a PDF into page images in the browser, so the review screen sends the same
// thing a camera photo sends and the server needs no PDF code.
//
// The reader is loaded only when a PDF is picked: it is a megabyte and a half, and
// nobody needs it while asking a question. If it cannot be loaded (the single-file
// build has no vendor folder), the caller shows the message that asks for photos.
import { config } from './config.js';

let readerPromise = null;

function loadReader() {
    if (!readerPromise) {
        readerPromise = import('../vendor/pdf.min.mjs').then((module) => {
            const pdfjs = module.default || module;
            pdfjs.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';
            return pdfjs;
        });
        // A failed load is remembered as a failure, not retried on every attempt.
        readerPromise.catch(() => {});
    }
    return readerPromise;
}

export async function readPdf(file, onProgress) {
    let pdfjs;
    try {
        pdfjs = await loadReader();
    } catch {
        return { ok: false, code: 'no_reader' };
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    let doc;
    try {
        doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false }).promise;
    } catch {
        // Encrypted, damaged, or not really a PDF.
        return { ok: false, code: 'unreadable' };
    }

    const limit = config.review.maxPages;
    const pages = Math.min(doc.numPages, limit);
    const images = [];
    try {
        for (let number = 1; number <= pages; number += 1) {
            const page = await doc.getPage(number);
            const base = page.getViewport({ scale: 1 });
            const scale = Math.min(2, Math.max(1, config.review.image.maxEdge / Math.max(base.width, base.height)));
            const viewport = page.getViewport({ scale });
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(viewport.width);
            canvas.height = Math.round(viewport.height);
            const context = canvas.getContext('2d');
            if (!context) throw new Error('no canvas');
            await page.render({ canvasContext: context, viewport }).promise;
            images.push(canvas.toDataURL('image/jpeg', config.review.image.quality));
            page.cleanup();
            if (onProgress) onProgress(number, pages);
        }
    } catch {
        return { ok: false, code: 'unreadable' };
    } finally {
        if (doc && doc.destroy) doc.destroy().catch(() => {});
    }

    return { ok: true, images, pages: images.length, total: doc.numPages, truncated: doc.numPages > images.length };
}
