// Camera scanning. Chrome on Android has a built-in BarcodeDetector (fast,
// reads QR and Code 128). Where it is missing, jsQR (vendored, Apache-2.0)
// decodes frames instead; it is loaded only when needed.
// USB and Bluetooth hand scanners type the code and press Enter, so the scan
// screen also keeps a text box focused: no camera needed at all.

let stream = null;
let timer = null;
let detector = null;

async function loadJsQR() {
  if (window.jsQR) return window.jsQR;
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'vendor/jsQR.js';
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
  return window.jsQR;
}

export async function start(video, onCode) {
  stop();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no-camera');
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
  video.srcObject = stream;
  await video.play();
  if ('BarcodeDetector' in window) {
    try { detector = new window.BarcodeDetector({ formats: ['qr_code', 'code_128'] }); } catch { detector = null; }
  }
  const jsQR = detector ? null : await loadJsQR();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let last = '';
  let lastAt = 0;
  const tick = async () => {
    if (!stream) return;
    try {
      let text = null;
      if (detector) {
        const found = await detector.detect(video);
        if (found.length) text = found[0].rawValue;
      } else if (video.videoWidth) {
        // Decode a centred square at reduced size: faster on cheap tablets.
        const side = Math.min(video.videoWidth, video.videoHeight);
        canvas.width = canvas.height = 480;
        ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, 480, 480);
        const img = ctx.getImageData(0, 0, 480, 480);
        const r = jsQR(img.data, 480, 480, { inversionAttempts: 'dontInvert' });
        if (r) text = r.data;
      }
      // Ignore the same code held in front of the camera (2.5 s window).
      if (text && (text !== last || Date.now() - lastAt > 2500)) {
        last = text;
        lastAt = Date.now();
        onCode(text);
      }
    } catch (e) { /* keep scanning */ }
    timer = setTimeout(tick, detector ? 120 : 200);
  };
  tick();
}

export function stop() {
  clearTimeout(timer);
  if (stream) stream.getTracks().forEach((tr) => tr.stop());
  stream = null;
}

export const running = () => !!stream;

// Feedback for a noisy floor: a short beep, a vibration, and a full-screen
// colour flash (the flash is done by the screen code).
let audio;
export function beep(ok = true) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = ok ? 1320 : 220;
    o.type = ok ? 'sine' : 'square';
    g.gain.value = 0.25;
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + (ok ? 0.12 : 0.35));
  } catch { /* no audio */ }
  if (navigator.vibrate) navigator.vibrate(ok ? 60 : [80, 60, 80]);
}
