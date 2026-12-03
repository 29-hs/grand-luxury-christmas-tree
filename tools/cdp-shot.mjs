// 精确视口截图
// 用法：node tools/cdp-shot.mjs <url> <width> <height> <dpr> <outPath> [waitMs]

const [url, w, h, dpr, out, waitMs] = process.argv.slice(2);
const WIDTH = Number(w || 507);
const HEIGHT = Number(h || 1528);
const DPR = Number(dpr || 1);
const WAIT = Number(waitMs || 2500);
const CDP = 'http://127.0.0.1:9334';

const target = await (await fetch(CDP + '/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.addEventListener('open', res);
  ws.addEventListener('error', rej);
});

let id = 0;
const pending = new Map();
const handlers = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method) {
    handlers.forEach((fn) => fn(msg));
  }
});

function send(method, params = {}) {
  const i = ++id;
  return new Promise((resolve) => {
    pending.set(i, resolve);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
}

function waitFor(method, timeout = 20000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout ' + method)), timeout);
    const fn = (msg) => {
      if (msg.method === method) {
        clearTimeout(t);
        handlers.splice(handlers.indexOf(fn), 1);
        resolve(msg.params);
      }
    };
    handlers.push(fn);
  });
}

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: WIDTH,
  height: HEIGHT,
  deviceScaleFactor: DPR,
  mobile: WIDTH < 800
});
const loaded = waitFor('Page.loadEventFired');
await send('Page.navigate', { url });
await loaded;
await new Promise((r) => setTimeout(r, WAIT));

const shot = await send('Page.captureScreenshot', { format: 'png' });
const fs = await import('node:fs');
fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
console.log('saved', out);

await send('Target.closeTarget', { targetId: target.id }).catch(() => {});
ws.close();
process.exit(0);
