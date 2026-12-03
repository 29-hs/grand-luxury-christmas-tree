// 手势失败路径 + 真实文件上传测试
// 用法：node tools/cdp-upload.mjs <pageUrl> <imagePath> [shotPath]

const PAGE_URL = process.argv[2] || 'http://127.0.0.1:8099/index.html?still=1';
const IMAGE = process.argv[3];
const SHOT = process.argv[4] || '';
const CDP = 'http://127.0.0.1:9334';

const target = await (
  await fetch(CDP + '/json/new?about:blank', { method: 'PUT' })
).json();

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
    handlers.forEach((h) => h(msg));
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
    const h = (msg) => {
      if (msg.method === method) {
        clearTimeout(t);
        handlers.splice(handlers.indexOf(h), 1);
        resolve(msg.params);
      }
    };
    handlers.push(h);
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await send('Page.enable');
await send('Runtime.enable');
await send('DOM.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 507,
  height: 1528,
  deviceScaleFactor: 1,
  mobile: true
});

const loaded = waitFor('Page.loadEventFired');
await send('Page.navigate', { url: PAGE_URL });
await loaded;
await sleep(1800);

async function evaluate(expression) {
  const res = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true
  });
  if (res.result && res.result.exceptionDetails) {
    return { error: res.result.exceptionDetails.text };
  }
  return res.result.result.value;
}

// 1. 手势按钮：没有摄像头时应给出错误提示而不是卡在“连接中”
const gesture = await evaluate(`(async () => {
  const btn = document.getElementById('gestureButton');
  btn.click();
  await new Promise(r => setTimeout(r, 2500));
  const toast = document.getElementById('toast');
  return {
    buttonText: btn.textContent,
    disabled: btn.disabled,
    live: document.getElementById('gestureCard').classList.contains('is-live'),
    toast: toast.textContent,
    toastVisible: toast.classList.contains('is-visible')
  };
})()`);

// 2. 真实文件上传
const doc = await send('DOM.getDocument', { depth: -1 });
const input = await send('DOM.querySelector', {
  nodeId: doc.result.root.nodeId,
  selector: '#fileInput'
});

await send('DOM.setFileInputFiles', {
  files: [IMAGE],
  nodeId: input.result.nodeId
});

await sleep(1500);

const upload = await evaluate(`(async () => {
  const before = window.TreeStage.photoCount();
  return { photos: before, toast: document.getElementById('toast').textContent };
})()`);

console.log(JSON.stringify({ gesture, upload }, null, 2));

if (SHOT) {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  const fs = await import('node:fs');
  fs.writeFileSync(SHOT, Buffer.from(shot.result.data, 'base64'));
}

await send('Target.closeTarget', { targetId: target.id }).catch(() => {});
ws.close();
process.exit(0);
