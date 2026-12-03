// 关闭指定调试端口的无头浏览器
const port = process.argv[2] || '9333';
const v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
const ws = new WebSocket(v.webSocketDebuggerUrl);
ws.addEventListener('open', () => {
  ws.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
  setTimeout(() => process.exit(0), 500);
});
ws.addEventListener('error', () => process.exit(0));
