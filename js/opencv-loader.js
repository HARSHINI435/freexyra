/* FreeXyra — OpenCV.js loader with real error reporting */

let loadPromise = null;

export function loadOpenCV(onProgress) {
  if (window.cv && window.cv.imread) return Promise.resolve(window.cv);
  if (loadPromise) return loadPromise;

  loadPromise = new Promise((resolve, reject) => {
    if (document.getElementById('opencv-script')) {
      // another call is mid-load but no promise captured; wait for it
      waitForReady(resolve, reject, onProgress);
      return;
    }
    const script = document.createElement('script');
    script.id = 'opencv-script';
    script.src = 'https://docs.opencv.org/4.8.0/opencv.js';
    script.async = true;
    script.onerror = () => {
      loadPromise = null;
      reject(new Error('Could not load the inpainting engine (OpenCV.js). Check your internet connection and reload the page.'));
    };
    script.onload = () => waitForReady(resolve, reject, onProgress);
    document.head.append(script);
  });
  return loadPromise;
}

function waitForReady(resolve, reject, onProgress, tries = 0) {
  if (window.cv && typeof window.cv.imread === 'function') {
    if (window.cv.Mat && typeof window.cv.Mat === 'function') {
      // Some OpenCV.js builds expose a self-returning then(), which makes a Promise hang forever.
      if (typeof window.cv.then === 'function') delete window.cv.then;
      resolve(window.cv);
      return;
    }
  }
  if (tries > 600) { // 60s
    loadPromise = null;
    reject(new Error('The inpainting engine took too long to start. Reload the page and try again.'));
    return;
  }
  if (onProgress && tries % 20 === 0) onProgress(Math.min(90, tries / 6));
  setTimeout(() => waitForReady(resolve, reject, onProgress, tries + 1), 100);
}
