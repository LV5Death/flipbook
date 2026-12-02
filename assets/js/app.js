/* Toyotetsu Türkiye 25. Yıl Kitabı — Self-Contained Corporate Flipbook Controller (ES2018, file:// UNC Safe) */
(function () {
  'use strict';

  var DATA = window.BOOK_DATA || { totalPages: 278, printedPages: 274, pageWidth: 1200, pageHeight: 1400, chapters: [] };
  var TOTAL_PAGES = DATA.totalPages;
  var LAST_INDEX = TOTAL_PAGES - 1;
  var PAGE_RATIO = DATA.pageWidth / DATA.pageHeight; // 6 / 7
  var ZOOM_SCALE = 1.85;
  var IDLE_RESET_MS = (function () {
    var m = /[?&]idle=(\d+)/.exec(window.location.search || '');
    if (m && m[1]) {
      var secs = Math.max(1, parseInt(m[1], 10) || 120);
      return secs * 1000;
    }
    return 120 * 1000;
  })();

  var stageViewport = document.getElementById('stage-viewport');
  var zoomLayer = document.getElementById('zoom-layer');
  var bookFrame = document.getElementById('book-frame');
  var bookEl = document.getElementById('book');
  var coverHint = document.getElementById('cover-hint');
  var zoomBadge = document.getElementById('zoom-badge');
  var btnPrev = document.getElementById('btn-prev');
  var btnNext = document.getElementById('btn-next');
  var btnCover = document.getElementById('btn-cover');
  var btnToc = document.getElementById('btn-toc');
  var btnTocClose = document.getElementById('btn-toc-close');
  var tocBackdrop = document.getElementById('toc-backdrop');
  var tocDrawer = document.getElementById('toc-drawer');
  var tocList = document.getElementById('toc-list');
  var pageSlider = document.getElementById('page-slider');
  var pageIndicator = document.getElementById('page-indicator');
  var pageJumpForm = document.getElementById('page-jump-form');
  var pageJumpInput = document.getElementById('page-jump-input');
  var btnZoom = document.getElementById('btn-zoom');
  var btnFullscreen = document.getElementById('btn-fullscreen');

  var engine = null;
  var currentIndex = 0;
  var currentPageW = 480;
  var currentPageH = 560;
  var currentPortrait = false;
  var isZoomed = false;
  var panX = 0;
  var panY = 0;
  var isDraggingPan = false;
  var panStartX = 0;
  var panStartY = 0;
  var panOriginX = 0;
  var panOriginY = 0;
  var isSliding = false;
  var resizeTimer = null;
  var tocOpen = false;
  var idleTimer = null;
  var lastActivityAt = 0;

  function pad3(num) {
    var s = String(num);
    while (s.length < 3) {
      s = '0' + s;
    }
    return s;
  }

  function pageImageUrl(idx) {
    return './pages/p' + pad3(idx) + '.webp';
  }

  function isPortraitViewport() {
    return window.innerWidth < window.innerHeight * 0.88;
  }

  function isDockedTocMode() {
    return window.innerWidth >= 1024;
  }

  function computeStageDimensions() {
    var portrait = isPortraitViewport();
    var dockedOffset = (tocOpen && isDockedTocMode()) ? 330 : 0;
    var vw = window.innerWidth - dockedOffset;
    var vh = window.innerHeight - 60;
    var sideMargin = portrait ? 16 : 152;
    var vertMargin = portrait ? 12 : 8;
    var availW = Math.max(240, vw - sideMargin);
    var availH = Math.max(280, vh - vertMargin);

    var pageW, pageH;
    if (portrait) {
      pageW = availW;
      pageH = pageW / PAGE_RATIO;
      if (pageH > availH) {
        pageH = availH;
        pageW = pageH * PAGE_RATIO;
      }
    } else {
      pageW = availW / 2;
      pageH = pageW / PAGE_RATIO;
      if (pageH > availH) {
        pageH = availH;
        pageW = pageH * PAGE_RATIO;
      }
    }

    pageW = Math.floor(pageW);
    pageH = Math.floor(pageH);
    return {
      portrait: portrait,
      pageW: pageW,
      pageH: pageH,
      frameW: portrait ? pageW : pageW * 2,
      frameH: pageH
    };
  }

  function applyFrameBounds(dims) {
    currentPageW = dims.pageW;
    currentPageH = dims.pageH;
    currentPortrait = dims.portrait;
    bookFrame.style.width = dims.frameW + 'px';
    bookFrame.style.height = dims.frameH + 'px';
  }

  function formatPageIndicator(idx) {
    if (idx <= 0) {
      return 'Ön Kapak';
    }
    if (idx >= LAST_INDEX) {
      return 'Arka Kapak';
    }
    if (currentPortrait) {
      if (idx === 1) {
        return 'Ön İç Kapak';
      }
      if (idx === LAST_INDEX - 1) {
        return 'Arka İç Kapak';
      }
      return 'Sayfa ' + (idx - 1) + ' / ' + DATA.printedPages;
    }

    var leftIdx = (idx % 2 === 1) ? idx : idx - 1;
    var rightIdx = leftIdx + 1;
    if (leftIdx <= 1) {
      return 'Sayfa 1';
    }
    if (rightIdx >= LAST_INDEX - 1) {
      return 'Sayfa ' + DATA.printedPages;
    }
    return 'Sayfa ' + (leftIdx - 1) + ' – ' + (rightIdx - 1);
  }

  function updateTocActive(idx) {
    var items = tocList.querySelectorAll('.toc-item');
    var activeChapterIdx = 0;
    var i;
    for (i = 0; i < DATA.chapters.length; i++) {
      if (idx >= DATA.chapters[i].flipIndex) {
        activeChapterIdx = i;
      }
    }
    for (i = 0; i < items.length; i++) {
      if (i === activeChapterIdx) {
        items[i].classList.add('is-active');
      } else {
        items[i].classList.remove('is-active');
      }
    }
  }

  function updateUI(idx) {
    currentIndex = idx;
    if (!isSliding) {
      pageSlider.value = String(idx);
    }
    pageIndicator.textContent = formatPageIndicator(idx);

    if (idx <= 0) {
      btnPrev.classList.add('is-hidden');
      coverHint.classList.add('is-visible');
    } else {
      btnPrev.classList.remove('is-hidden');
      coverHint.classList.remove('is-visible');
    }

    if (idx >= LAST_INDEX) {
      btnNext.classList.add('is-hidden');
    } else {
      btnNext.classList.remove('is-hidden');
    }

    updateTocActive(idx);
  }

  function setZoom(enabled) {
    isZoomed = Boolean(enabled);
    if (!isZoomed) {
      panX = 0;
      panY = 0;
      isDraggingPan = false;
      stageViewport.classList.remove('is-zoomed', 'is-panning');
      zoomLayer.style.transform = 'translate3d(0px, 0px, 0px) scale(1)';
      btnZoom.classList.remove('is-active');
      zoomBadge.classList.remove('is-visible');
    } else {
      panX = 0;
      panY = 0;
      stageViewport.classList.add('is-zoomed');
      zoomLayer.style.transform = 'translate3d(0px, 0px, 0px) scale(' + ZOOM_SCALE + ')';
      btnZoom.classList.add('is-active');
      zoomBadge.classList.add('is-visible');
    }
  }

  function clampPan(x, y) {
    var maxX = Math.max(140, Math.round(currentPageW * 0.78));
    var maxY = Math.max(120, Math.round(currentPageH * 0.48));
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y))
    };
  }

  function renderZoomTransform() {
    zoomLayer.style.transform = 'translate3d(' + panX + 'px, ' + panY + 'px, 0px) scale(' + ZOOM_SCALE + ')';
  }

  function bindZoomPanEvents() {
    function startPan(clientX, clientY) {
      if (!isZoomed) {
        return;
      }
      isDraggingPan = true;
      panStartX = clientX;
      panStartY = clientY;
      panOriginX = panX;
      panOriginY = panY;
      stageViewport.classList.add('is-panning');
    }

    function movePan(clientX, clientY) {
      if (!isZoomed || !isDraggingPan) {
        return;
      }
      var next = clampPan(panOriginX + (clientX - panStartX), panOriginY + (clientY - panStartY));
      panX = next.x;
      panY = next.y;
      renderZoomTransform();
    }

    function endPan() {
      if (!isDraggingPan) {
        return;
      }
      isDraggingPan = false;
      stageViewport.classList.remove('is-panning');
    }

    stageViewport.addEventListener('mousedown', function (e) {
      if (!isZoomed) {
        return;
      }
      e.stopPropagation();
      e.preventDefault();
      startPan(e.clientX, e.clientY);
    }, true);

    window.addEventListener('mousemove', function (e) {
      if (!isZoomed || !isDraggingPan) {
        return;
      }
      e.stopPropagation();
      movePan(e.clientX, e.clientY);
    }, true);

    window.addEventListener('mouseup', function () {
      endPan();
    }, true);

    stageViewport.addEventListener('touchstart', function (e) {
      if (!isZoomed || !e.touches || e.touches.length === 0) {
        return;
      }
      e.stopPropagation();
      e.preventDefault();
      startPan(e.touches[0].clientX, e.touches[0].clientY);
    }, { capture: true, passive: false });

    window.addEventListener('touchmove', function (e) {
      if (!isZoomed || !isDraggingPan || !e.touches || e.touches.length === 0) {
        return;
      }
      e.stopPropagation();
      e.preventDefault();
      movePan(e.touches[0].clientX, e.touches[0].clientY);
    }, { capture: true, passive: false });

    window.addEventListener('touchend', function () {
      endPan();
    }, true);

    stageViewport.addEventListener('dblclick', function (e) {
      e.preventDefault();
      setZoom(!isZoomed);
    });
  }

  function refreshLayout() {
    var dims = computeStageDimensions();
    applyFrameBounds(dims);
    if (engine) {
      engine.resize(dims.pageW, dims.pageH, dims.portrait);
      updateUI(engine.getCurrentPageIndex());
    }
  }

  function openToc(open, skipResize) {
    tocOpen = Boolean(open);
    if (tocOpen) {
      tocDrawer.classList.add('is-open');
      btnToc.classList.add('is-active');
      if (isDockedTocMode()) {
        document.body.classList.add('is-toc-docked');
        tocBackdrop.classList.remove('is-open');
      } else {
        document.body.classList.remove('is-toc-docked');
        tocBackdrop.classList.add('is-open');
      }
    } else {
      tocDrawer.classList.remove('is-open');
      tocBackdrop.classList.remove('is-open');
      btnToc.classList.remove('is-active');
      document.body.classList.remove('is-toc-docked');
    }
    if (!skipResize) {
      refreshLayout();
    }
  }

  function buildTocDrawer() {
    var frag = document.createDocumentFragment();
    var i;
    for (i = 0; i < DATA.chapters.length; i++) {
      var ch = DATA.chapters[i];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toc-item';
      btn.setAttribute('data-index', String(ch.flipIndex));

      var lbl = document.createElement('span');
      lbl.className = 'toc-item-label';
      lbl.textContent = ch.label;

      var badge = document.createElement('span');
      badge.className = 'toc-item-badge';
      badge.textContent = ch.badge;

      btn.appendChild(lbl);
      btn.appendChild(badge);
      (function (targetIdx) {
        btn.addEventListener('click', function () {
          if (!isDockedTocMode()) {
            openToc(false);
          }
          navigateToPage(targetIdx);
        });
      })(ch.flipIndex);

      frag.appendChild(btn);
    }
    tocList.appendChild(frag);
  }

  function navigateToPage(targetIdx) {
    var idx = Math.max(0, Math.min(LAST_INDEX, targetIdx));
    if (isZoomed) {
      setZoom(false);
    }
    if (engine) {
      engine.goToPage(idx, true);
    }
  }

  function stepNext() {
    if (isZoomed) {
      setZoom(false);
    }
    if (engine) {
      engine.flipNext();
    }
  }

  function stepPrev() {
    if (isZoomed) {
      setZoom(false);
    }
    if (engine) {
      engine.flipPrev();
    }
  }

  function toggleFullscreen() {
    try {
      var docEl = document.documentElement;
      var isFull = document.fullscreenElement || document.webkitFullscreenElement;
      if (!isFull) {
        if (docEl.requestFullscreen) {
          docEl.requestFullscreen();
        } else if (docEl.webkitRequestFullscreen) {
          docEl.webkitRequestFullscreen();
        }
      } else {
        if (document.exitFullscreen) {
          document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
          document.webkitExitFullscreen();
        }
      }
    } catch (e) {}
  }

  function syncFullscreenButton() {
    var isFull = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    if (isFull) {
      btnFullscreen.classList.add('is-active');
    } else {
      btnFullscreen.classList.remove('is-active');
    }
  }

  function bindControls() {
    btnPrev.addEventListener('click', stepPrev);
    btnNext.addEventListener('click', stepNext);
    btnCover.addEventListener('click', function () {
      if (!isDockedTocMode()) {
        openToc(false);
      }
      navigateToPage(0);
    });

    btnToc.addEventListener('click', function () {
      openToc(!tocOpen);
    });
    btnTocClose.addEventListener('click', function () {
      openToc(false);
    });
    tocBackdrop.addEventListener('click', function () {
      openToc(false);
    });

    btnZoom.addEventListener('click', function () {
      setZoom(!isZoomed);
    });
    zoomBadge.addEventListener('click', function () {
      setZoom(false);
    });

    btnFullscreen.addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', syncFullscreenButton);
    document.addEventListener('webkitfullscreenchange', syncFullscreenButton);

    pageSlider.addEventListener('input', function () {
      isSliding = true;
      var val = parseInt(pageSlider.value, 10) || 0;
      pageIndicator.textContent = formatPageIndicator(val);
    });

    pageSlider.addEventListener('change', function () {
      isSliding = false;
      var val = parseInt(pageSlider.value, 10) || 0;
      navigateToPage(val);
    });

    pageJumpForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var cleaned = pageJumpInput.value.replace(/[^0-9]/g, '');
      var raw = parseInt(cleaned, 10);
      if (!isNaN(raw)) {
        var clampedBookPage = Math.max(1, Math.min(DATA.printedPages, raw));
        navigateToPage(clampedBookPage + 1);
      }
      pageJumpInput.value = '';
      pageJumpInput.blur();
    });

    document.addEventListener('keydown', function (e) {
      var activeTag = document.activeElement && document.activeElement.tagName ? document.activeElement.tagName.toLowerCase() : '';
      if (activeTag === 'input') {
        if (e.key === 'Escape' || e.keyCode === 27) {
          pageJumpInput.blur();
        }
        return;
      }
      if (e.key === 'ArrowRight' || e.keyCode === 39) {
        stepNext();
      } else if (e.key === 'ArrowLeft' || e.keyCode === 37) {
        stepPrev();
      } else if (e.key === 'Home' || e.keyCode === 36) {
        navigateToPage(0);
      } else if (e.key === 'End' || e.keyCode === 35) {
        navigateToPage(LAST_INDEX);
      } else if (e.key === 'Escape' || e.keyCode === 27) {
        openToc(false);
        if (isZoomed) {
          setZoom(false);
        }
      }
    });

    window.addEventListener('resize', function () {
      if (resizeTimer) {
        window.clearTimeout(resizeTimer);
      }
      resizeTimer = window.setTimeout(function () {
        openToc(tocOpen, true);
        refreshLayout();
      }, 120);
    });

    document.addEventListener('contextmenu', function (e) {
      if (e.target !== pageJumpInput) {
        e.preventDefault();
      }
    });
    document.addEventListener('dragstart', function (e) {
      e.preventDefault();
    });
  }

  function handleIdleTimeout() {
    if (isZoomed) {
      setZoom(false);
    }
    if (isDockedTocMode()) {
      if (!tocOpen) {
        openToc(true);
      }
    } else if (tocOpen) {
      openToc(false);
    }
    if (currentIndex !== 0) {
      navigateToPage(0);
    }
  }

  function resetIdleTimer(force) {
    var now = Date.now();
    if (!force && lastActivityAt && (now - lastActivityAt) < 500) {
      return;
    }
    lastActivityAt = now;
    if (idleTimer) {
      window.clearTimeout(idleTimer);
    }
    idleTimer = window.setTimeout(handleIdleTimeout, IDLE_RESET_MS);
  }

  function bindIdleReset() {
    var throttledEvents = ['mousemove', 'touchmove', 'wheel'];
    var immediateEvents = ['mousedown', 'touchstart', 'keydown', 'click', 'input'];
    var i;

    for (i = 0; i < throttledEvents.length; i++) {
      window.addEventListener(throttledEvents[i], function () {
        resetIdleTimer(false);
      }, { passive: true, capture: true });
    }
    for (i = 0; i < immediateEvents.length; i++) {
      window.addEventListener(immediateEvents[i], function () {
        resetIdleTimer(true);
      }, { passive: true, capture: true });
    }
  }

  function boot() {
    buildTocDrawer();
    bindZoomPanEvents();
    bindControls();
    bindIdleReset();

    // Open İçindekiler by default on desktop (>= 1024px) before measuring stage
    openToc(isDockedTocMode(), true);
    var dims = computeStageDimensions();
    applyFrameBounds(dims);

    engine = new window.FlipBookEngine(bookEl, {
      totalPages: TOTAL_PAGES,
      pageWidth: dims.pageW,
      pageHeight: dims.pageH,
      portrait: dims.portrait,
      pageUrl: pageImageUrl
    });

    engine.on('flip', function (e) {
      var idx = (e && typeof e.data === 'number') ? e.data : engine.getCurrentPageIndex();
      if (isZoomed) {
        setZoom(false);
      }
      updateUI(idx);
      resetIdleTimer(true);
    });

    updateUI(0);
    resetIdleTimer(true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
