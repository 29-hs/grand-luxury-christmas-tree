# 圣诞树 · GRAND LUXURY

一个用 Canvas 2D 实时绘制的交互式圣诞树装置：三千多枚金色光点、九张悬浮的宝丽来，
以及可以随时「散开」的光影。无构建、无依赖、不读取摄像头与麦克风。

![预览](shot-mobile.png)

## 打开

双击 `index.html` 即可。所有资源都在本地，不需要服务器。

## 交互

| 操作 | 效果 |
| --- | --- |
| 拖动 | 旋转圣诞树（带惯性） |
| 滚轮 / `+` `-` | 拉近拉远 |
| 点击照片 | 放大查看 |
| 散开 / 聚拢 | 光点炸开成星云，再收回成树 |
| 自动旋转 | 开关缓慢自转 |
| 上传照片 | 把自己的照片挂上树，一次最多 6 张、树上最多 14 张 |

上传的照片只保存在当前页面内存里，刷新即恢复默认的九张。

`?still=1` 为静态导出模式：跳过入场动画、停止自转，用于截图与海报。
`?still=1&scatter=1` 可直接查看散开后的形态。

## 结构

```
index.html          页面与所有文案
assets/styles.css   排版、控件、弹窗
assets/scene.js     粒子树、宝丽来、星、投影与交互
assets/ui.js        控件、上传、灯箱
tools/              无头浏览器验证脚本（开发用，可选）
```

## 实现要点

- **不是贴图**：树的每个光点都有三维坐标（高度 t、角度 θ、半径 r），每帧按
  `F / (D - z)` 做透视投影，再按深度拆成前后两层，和宝丽来一起做遮挡排序。
- **加色混合**：光点、浮尘、星芒都用 `globalCompositeOperation = "lighter"`，
  叠加出金色泛光，因此不需要真正的辉光后处理。
- **体积感**：沿锥体铺 13 层横向柔光，让稀疏的光点之间产生暖雾。
- **照片是画出来的**：九张宝丽来的画面由 Canvas 程序化生成（散景、礼物、
  雪窗、烛光……），宝丽来相纸与手写体标题也各是一张预渲染精灵，只画一次。
- **散开**：每颗粒子带一个随机爆散距离，散开时一部分飞远、一部分留在原处，
  所以炸开后仍能看出树的残影。
- **自适应**：竖屏取视口高度的 65%，横屏取 80% 并横向拉宽 30%；
  视口变化时逐帧检测并重排。

## 验证

`tools/` 里是 CDP 脚本，用带 `--remote-debugging-port=9334` 的 Edge/Chrome 运行：

```bash
node tools/cdp-test.mjs   "file:///ABSOLUTE/PATH/index.html?still=1" 507 1528 1
node tools/cdp-shot.mjs   "file:///ABSOLUTE/PATH/index.html?still=1" 507 1528 1 shot.png
node tools/cdp-upload.mjs "file:///ABSOLUTE/PATH/index.html?still=1" photo.jpg
```

`cdp-test` 检查散开/旋转按钮、上传 API、弹窗、灯箱、帧率与 JS 错误；
`cdp-upload` 走真实的 `<input type=file>` 上传路径；`cdp-shot` 按指定视口与 DPR 截图。

实测：507×1528@1 / 507×1528@2 / 1440×900@1 均在 60 fps 以上，无控制台错误。

## 浏览器要求

Chrome / Edge / Safari 的较新版本。依赖 Canvas 2D 的加色混合、离屏画布与
`requestAnimationFrame`，没有使用任何第三方库。
