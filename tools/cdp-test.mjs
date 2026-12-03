// CDP 冒烟测试：交互、帧率、画面
// 用法：node tools/cdp-test.mjs <pageUrl> [width] [height] [dpr] [screenshotPath]
// 前置：无头浏览器开 --remote-debugging-port=9334，页面由本地 http 服务提供

const PAGE_URL = process.argv[2] || 'http://127.0.0.1:8099/index.html?still=1';
const WIDTH = Number(process.argv[3] || 507);
const HEIGHT = Number(process.argv[4] || 1528);
const DPR = Number(process.argv[5] || 1);
const SHOT = process.argv[6] || '';

const CDP = 'http://127.0.0.1:9334';

async function newTarget() {
  const res = await fetch(CDP + '/json/new?about:blank', { method: 'PUT' });
  return res.json();
}

class Client {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.handlers = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        this.pending.get(msg.id)(msg);
        this.pending.delete(msg.id);
      } else if (msg.method) {
        this.handlers.forEach((h) => h(msg));
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  waitFor(method, timeout = 20000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout ' + method)), timeout);
      const h = (msg) => {
        if (msg.method === method) {
          clearTimeout(timer);
          this.handlers = this.handlers.filter((x) => x !== h);
          resolve(msg.params);
        }
      };
      this.handlers.push(h);
    });
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const target = await newTarget();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve);
  ws.addEventListener('error', reject);
});

const client = new Client(ws);
await client.send('Page.enable');
await client.send('Runtime.enable');
await client.send('Emulation.setDeviceMetricsOverride', {
  width: WIDTH,
  height: HEIGHT,
  deviceScaleFactor: DPR,
  mobile: WIDTH < 800
});
await client.send('Page.addScriptToEvaluateOnNewDocument', {
  source:
    'window.__errors=[];window.addEventListener("error",e=>window.__errors.push(String(e.message)));' +
    'window.addEventListener("unhandledrejection",e=>window.__errors.push("rejection:"+String(e.reason)));'
});

const loaded = client.waitFor('Page.loadEventFired');
await client.send('Page.navigate', { url: PAGE_URL });
await loaded;
await sleep(2200);

const expr = `(async () => {
  const out = {};
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  out.hasStage = typeof window.TreeStage === 'object';
  out.dpr = window.devicePixelRatio;

  const cv = document.getElementById('stage');
  const g = cv.getContext('2d');
  let sum = 0, n = 0;
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  for (let i = 0; i < d.length; i += 800) { sum += d[i] + d[i + 1] + d[i + 2]; n++; }
  out.avgBrightness = +(sum / n / 3).toFixed(1);
  out.canvas = cv.width + 'x' + cv.height;

  const sb = document.getElementById('scatterButton');
  sb.click();
  out.scatterPressed = sb.getAttribute('aria-pressed');
  out.scatterLabel = sb.querySelector('.ctl-text').textContent.length > 0;
  await sleep(400);
  sb.click();
  out.scatterBack = sb.getAttribute('aria-pressed');

  const rb = document.getElementById('rotateButton');
  const before = rb.getAttribute('aria-pressed');
  rb.click();
  out.rotateToggled = before !== rb.getAttribute('aria-pressed');
  rb.click();

  const c = document.createElement('canvas');
  c.width = 60; c.height = 80;
  const cg = c.getContext('2d');
  cg.fillStyle = '#c33'; cg.fillRect(0, 0, 60, 80);
  const n0 = window.TreeStage.photoCount();
  window.TreeStage.addPhoto(c, 'TEST');
  await sleep(250);
  out.photoAdded = window.TreeStage.photoCount() - n0;

  document.getElementById('infoButton').click();
  await sleep(120);
  out.modalOpened = !document.getElementById('infoModal').hidden;
  document.getElementById('infoModal').querySelector('[data-close]').click();
  await sleep(80);
  out.modalClosed = document.getElementById('infoModal').hidden;

  const px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  window.TreeStage.onPhotoSelect({ url: px, caption: 'TEST' });
  await sleep(150);
  out.lightboxOpened = !document.getElementById('lightbox').hidden;
  out.lightboxCaption = document.getElementById('lightboxCaption').textContent;
  document.getElementById('lightbox').querySelector('[data-close]').click();
  await sleep(80);
  out.lightboxClosed = document.getElementById('lightbox').hidden;

  const fps = await new Promise((resolve) => {
    let frames = 0;
    const t0 = performance.now();
    function tick() {
      frames++;
      if (performance.now() - t0 < 1500) requestAnimationFrame(tick);
      else resolve(Math.round(frames / ((performance.now() - t0) / 1000)));
    }
    requestAnimationFrame(tick);
  });
  out.fps = fps;
  out.errors = window.__errors || [];
  return out;
})()`;

const res = await client.send('Runtime.evaluate', {
  expression: expr,
  awaitPromise: true,
  returnByValue: true
});

const value = res.result && res.result.result ? res.result.result.value : null;
const exception = res.result && res.result.exceptionDetails;
console.log(JSON.stringify(value || { exception }, null, 2));

if (SHOT) {
  const shot = await client.send('Page.captureScreenshot', { format: 'png' });
  const fs = await import('node:fs');
  fs.writeFileSync(SHOT, Buffer.from(shot.result.data, 'base64'));
}

await client.send('Target.closeTarget', { targetId: target.id }).catch(() => {});
ws.close();
process.exit(0);
