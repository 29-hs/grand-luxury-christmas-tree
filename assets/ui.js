/* =========================================================
   ui.js — 控件、弹窗与上传
   ========================================================= */
(function () {
  'use strict';

  const $ = function (id) {
    return document.getElementById(id);
  };

  const stage = window.TreeStage;

  const scatterButton = $('scatterButton');
  const rotateButton = $('rotateButton');
  const uploadButton = $('uploadButton');
  const fileInput = $('fileInput');
  const toast = $('toast');

  const infoButton = $('infoButton');
  const infoModal = $('infoModal');
  const lightbox = $('lightbox');
  const lightboxImage = $('lightboxImage');
  const lightboxCaption = $('lightboxCaption');

  // ------------------------------------------------------- toast
  let toastTimer = 0;

  function showToast(text, duration) {
    toast.textContent = text;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove('is-visible');
    }, duration || 2600);
  }

  // ------------------------------------------------------- modals
  let lastFocus = null;

  function openModal(el) {
    lastFocus = document.activeElement;
    el.hidden = false;
    const focusTarget = el.querySelector('.modal-close, .modal-x, button');
    if (focusTarget) setTimeout(function () { focusTarget.focus(); }, 60);
  }

  function closeModal(el) {
    if (el.hidden) return;
    el.hidden = true;
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  document.addEventListener('click', function (e) {
    const closer = e.target.closest('[data-close]');
    if (!closer) return;
    const modal = closer.closest('.modal');
    if (modal) closeModal(modal);
  });

  window.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    const open = document.querySelector('.modal:not([hidden])');
    if (open) closeModal(open);
  });

  infoButton.addEventListener('click', function () {
    openModal(infoModal);
  });

  // ------------------------------------------------------- 形态
  function syncScatter(on) {
    scatterButton.setAttribute('aria-pressed', on ? 'true' : 'false');
    scatterButton.querySelector('.ctl-text').textContent = on ? '聚拢' : '散开';
  }

  stage.onScatterChange = function (on) {
    syncScatter(on);
  };

  scatterButton.addEventListener('click', function () {
    const next = !stage.getScattered();
    stage.setScatter(next);
    showToast(next ? '光影散开 · 星屑漂浮' : '光影聚拢 · 圣诞树成形');
  });

  // ------------------------------------------------------- 自动旋转
  function syncRotate(on) {
    rotateButton.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  rotateButton.addEventListener('click', function () {
    const on = !stage.getAutoRotate();
    stage.setAutoRotate(on);
    syncRotate(on);
    showToast(on ? '自动旋转 · 已开启' : '自动旋转 · 已暂停');
  });

  syncRotate(stage.getAutoRotate());

  // ------------------------------------------------------- 上传照片
  function cleanCaption(name) {
    const base = String(name || '')
      .replace(/\.[^.]+$/, '')
      .replace(/[_\-.]+/g, ' ')
      .trim();
    if (!base) return '我的照片';
    return base.length > 8 ? base.slice(0, 8) : base;
  }

  function loadImage(url) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = url;
    });
  }

  uploadButton.addEventListener('click', function () {
    fileInput.click();
  });

  fileInput.addEventListener('change', async function () {
    const files = Array.prototype.slice
      .call(fileInput.files || [])
      .filter(function (f) { return f.type.indexOf('image/') === 0; })
      .slice(0, 6);

    if (!files.length) {
      fileInput.value = '';
      return;
    }

    let added = 0;
    for (let i = 0; i < files.length; i++) {
      const url = URL.createObjectURL(files[i]);
      try {
        const img = await loadImage(url);
        stage.addPhoto(img, cleanCaption(files[i].name), url);
        added++;
      } catch (err) {
        URL.revokeObjectURL(url);
      }
    }

    fileInput.value = '';

    if (!added) {
      showToast('照片读取失败，换一张试试');
      return;
    }
    showToast('已挂上 ' + added + ' 张照片 · 点击可放大');
  });

  // ------------------------------------------------------- 照片灯箱
  stage.onPhotoSelect = function (photo) {
    if (!photo.url) return;
    lightboxImage.src = photo.url;
    lightboxImage.alt = photo.caption || '圣诞照片';
    lightboxCaption.textContent = photo.caption || '';
    openModal(lightbox);
  };

  // ------------------------------------------------------- 首次提示
  let hinted = false;

  function hint() {
    if (hinted) return;
    hinted = true;
    showToast('拖动旋转 · 滚轮缩放 · 点击照片放大', 3600);
  }

  window.setTimeout(hint, 5400);

  if (/[?&]still=1/.test(window.location.search)) {
    hinted = true;
    toast.style.display = 'none';
  }
})();
