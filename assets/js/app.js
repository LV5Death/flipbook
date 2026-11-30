/* Toyotetsu Türkiye 25. Yıl Kitabı — StPageFlip Kiosk Controller (Strict ES2018 for Chromium 79) */
(function () {
  'use strict';

  var DATA = window.BOOK_DATA || { totalPages: 278, printedPages: 274, pageWidth: 1200, pageHeight: 1400, chapters: [] };
  var TOTAL_PAGES = DATA.totalPages;
  var LAST_INDEX = TOTAL_PAGES - 1;
  var PAGE_RATIO = DATA.pageWidth / DATA.pageHeight; // 6 / 7
  var ZOOM_SCALE = 1.85;

  // Always keep cover, opening spreads, and closing spreads warm in memory
  var PINNED_PAGES = {
    0: true, 1: true, 2: true, 3: true, 4: true,
    274: true, 275: true, 276: true, 277: true
  };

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
  var btnZoom = document.getElementById('btn-zoom');
  var btnFullscreen = document.getElementById('btn-fullscreen');
  var fallbackNotice = document.getElementById('fallback-notice');

  var pageNodes = [];
  var pageImgs = [];
  var pageFlip = null;
  var useFallbackReader = false;
  var currentIndex = 0;
  var isZoomed = false;
  var panX = 0;
  var panY = 0;
  var isDraggingPan = false;
  var panStartX = 0;
  var panStartY = 0;
  var panOriginX = 0;
  var panOriginY = 0;
  var resizeTimer = null;
  var isSliding = false;
  var currentPageW = 480;
  var currentPageH = 560;
  var currentPortrait = false;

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
    return window.innerWidth < window.innerHeight * 0.95;
  }

  function computeStageDimensions() {
    var portrait = isPortraitViewport();
    var vw = window.innerWidth;
    var vh = window.innerHeight - 68; // reserve bottom HUD bar
    var sideMargin = portrait ? 28 : 168;
    var vertMargin = portrait ? 32 : 42;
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
      // Landscape 2-page spread width = 2 * pageW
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

  function buildPageElements() {
    var frag = document.createDocumentFragment();
    var i;
    for (i = 0; i < TOTAL_PAGES; i++) {
      var pageDiv = document.createElement('div');
      var cls = 'book-page is-loading';
      if (i === 0) {
        cls += ' is-cover is-front-cover';
      } else if (i === LAST_INDEX) {
        cls += ' is-cover is-back-cover';
      } else if (i === 1 || i === LAST_INDEX - 1) {
        cls += ' is-endpaper';
      }

      if (i > 0 && i < LAST_INDEX) {
        cls += (i % 2 === 1) ? ' is-left-page' : ' is-right-page';
      }

      pageDiv.className = cls;
      if (i === 0 || i === LAST_INDEX) {
        pageDiv.setAttribute('data-density', 'hard');
      } else {
        pageDiv.setAttribute('data-density', 'soft');
      }

      var img = document.createElement('img');
      img.className = 'page-img';
      img.setAttribute('draggable', 'false');
      img.setAttribute('data-src', pageImageUrl(i));
      if (i === 0) {
        img.alt = 'Toyotetsu Türkiye 25. Yıl Kitabı — Ön Kapak';
      } else if (i === LAST_INDEX) {
        img.alt = 'Toyotetsu Türkiye 25. Yıl Kitabı — Arka Kapak';
      } else if (i === 1 || i === LAST_INDEX - 1) {
        img.alt = 'İç Kapak';
      } else {
        img.alt = 'Sayfa ' + (i - 1);
      }

      (function (wrapNode, imageNode) {
        imageNode.addEventListener('load', function () {
          wrapNode.classList.remove('is-loading');
        });
      })(pageDiv, img);

      var gutter = document.createElement('div');
      gutter.className = 'page-gutter';

      pageDiv.appendChild(img);
      pageDiv.appendChild(gutter);
      frag.appendChild(pageDiv);

      pageNodes.push(pageDiv);
      pageImgs.push(img);
    }
    bookEl.appendChild(frag);
  }

  function hydrateWindow(centerIdx, waitIndices, onReady) {
    var keepMin = Math.max(0, centerIdx - 14);
    var keepMax = Math.min(LAST_INDEX, centerIdx + 16);
    var loadMin = Math.max(0, centerIdx - 6);
    var loadMax = Math.min(LAST_INDEX, centerIdx + 8);
    var i;

    for (i = 0; i < TOTAL_PAGES; i++) {
      var img = pageImgs[i];
      var shouldKeep = PINNED_PAGES[i] || (i >= keepMin && i <= keepMax);
      var shouldLoad = PINNED_PAGES[i] || (i >= loadMin && i <= loadMax);

      if (shouldLoad) {
        if (!img.getAttribute('src')) {
          img.setAttribute('src', img.getAttribute('data-src'));
        }
      } else if (!shouldKeep) {
        if (img.getAttribute('src')) {
          img.removeAttribute('src');
          pageNodes[i].classList.add('is-loading');
        }
      }
    }

    if (!onReady) {
      return;
    }

    var targets = waitIndices || [centerIdx];
    var pending = 0;
    var finished = false;

    function done() {
      if (finished) {
        return;
      }
      finished = true;
      onReady();
    }

    for (i = 0; i < targets.length; i++) {
      var idx = targets[i];
      if (idx < 0 || idx > LAST_INDEX) {
        continue;
      }
      var targetImg = pageImgs[idx];
      if (!targetImg.getAttribute('src')) {
        targetImg.setAttribute('src', targetImg.getAttribute('data-src'));
      }
      if (!targetImg.complete || targetImg.naturalWidth === 0) {
        pending++;
        (function (el) {
          var onStep = function () {
            el.removeEventListener('load', onStep);
            el.removeEventListener('error', onStep);
            pending--;
            if (pending <= 0) {
              done();
            }
          };
          el.addEventListener('load', onStep);
          el.addEventListener('error', onStep);
        })(targetImg);
      }
    }

    if (pending === 0) {
      done();
    } else {
      window.setTimeout(done, 250);
    }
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

    // Landscape spread pairs: (1,2), (3,4), ..., (275,276)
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

    if (idx >= LAST_INDEX || (!currentPortrait && idx >= LAST_INDEX)) {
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
    var maxX = Math.max(120, Math.round(currentPageW * 0.72));
    var maxY = Math.max(120, Math.round(currentPageH * 0.48));
    var cx = Math.max(-maxX, Math.min(maxX, x));
    var cy = Math.max(-maxY, Math.min(maxY, y));
    return { x: cx, y: cy };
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

    // Intercept mouse/touch events in capture phase when zoomed so StPageFlip does not flip while panning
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
  }

  function openToc(open) {
    if (open) {
      tocBackdrop.classList.add('is-open');
      tocDrawer.classList.add('is-open');
      btnToc.classList.add('is-active');
    } else {
      tocBackdrop.classList.remove('is-open');
      tocDrawer.classList.remove('is-open');
      btnToc.classList.remove('is-active');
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
          openToc(false);
          navigateToPage(targetIdx);
        });
      })(ch.flipIndex);

      frag.appendChild(btn);
    }
    tocList.appendChild(frag);
  }

  function renderFallbackSpread(idx) {
    var leftIdx, rightIdx;
    var i;
    for (i = 0; i < TOTAL_PAGES; i++) {
      pageNodes[i].style.display = 'none';
      pageNodes[i].style.width = currentPageW + 'px';
      pageNodes[i].style.height = currentPageH + 'px';
      pageNodes[i].style.position = 'relative';
    }
    if (currentPortrait || idx === 0 || idx === LAST_INDEX) {
      pageNodes[idx].style.display = 'block';
      bookEl.style.width = currentPageW + 'px';
      bookEl.style.height = currentPageH + 'px';
      bookEl.style.display = 'flex';
      bookEl.style.justifyContent = 'center';
    } else {
      leftIdx = (idx % 2 === 1) ? idx : idx - 1;
      rightIdx = leftIdx + 1;
      pageNodes[leftIdx].style.display = 'block';
      if (rightIdx <= LAST_INDEX) {
        pageNodes[rightIdx].style.display = 'block';
      }
      bookEl.style.width = (currentPageW * 2) + 'px';
      bookEl.style.height = currentPageH + 'px';
      bookEl.style.display = 'flex';
    }
    hydrateWindow(idx);
    updateUI(idx);
  }

  function navigateToPage(targetIdx) {
    var idx = Math.max(0, Math.min(LAST_INDEX, targetIdx));
    if (isZoomed) {
      setZoom(false);
    }

    if (useFallbackReader) {
      renderFallbackSpread(idx);
      return;
    }
    if (!pageFlip) {
      return;
    }

    var waitList = [idx - 1, idx, idx + 1, idx + 2];
    hydrateWindow(idx, waitList, function () {
      var delta = Math.abs(idx - currentIndex);
      if (delta <= 6 && typeof pageFlip.flip === 'function') {
        pageFlip.flip(idx);
      } else {
        pageFlip.turnToPage(idx);
        updateUI(idx);
      }
    });
  }

  function stepNext() {
    if (isZoomed) {
      setZoom(false);
    }
    if (useFallbackReader) {
      var nextIdx = (currentPortrait || currentIndex === 0) ? currentIndex + 1 : currentIndex + 2;
      renderFallbackSpread(Math.min(LAST_INDEX, nextIdx));
      return;
    }
    if (!pageFlip) {
      return;
    }
    var target = Math.min(LAST_INDEX, currentIndex + (currentPortrait ? 1 : 2));
    hydrateWindow(target, [target - 1, target, target + 1], function () {
      pageFlip.flipNext();
    });
  }

  function stepPrev() {
    if (isZoomed) {
      setZoom(false);
    }
    if (useFallbackReader) {
      var prevIdx = (currentPortrait || currentIndex <= 1) ? currentIndex - 1 : currentIndex - 2;
      renderFallbackSpread(Math.max(0, prevIdx));
      return;
    }
    if (!pageFlip) {
      return;
    }
    var target = Math.max(0, currentIndex - (currentPortrait ? 1 : 2));
    hydrateWindow(target, [target - 1, target, target + 1], function () {
      pageFlip.flipPrev();
    });
  }

  function toggleFullscreen() {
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
  }

  function syncFullscreenButton() {
    var isFull = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    if (isFull) {
      btnFullscreen.classList.add('is-active');
    } else {
      btnFullscreen.classList.remove('is-active');
    }
  }

  function initStPageFlip() {
    var dims = computeStageDimensions();
    applyFrameBounds(dims);
    hydrateWindow(0);

    if (typeof window.St === 'undefined' || !window.St.PageFlip) {
      useFallbackReader = true;
      fallbackNotice.style.display = 'block';
      renderFallbackSpread(0);
      return;
    }

    pageFlip = new window.St.PageFlip(bookEl, {
      width: 1200,
      height: 1400,
      size: 'stretch',
      minWidth: 240,
      maxWidth: 1600,
      minHeight: 280,
      maxHeight: 1866,
      maxShadowOpacity: 0.55,
      drawShadow: true,
      showCover: true,
      mobileScrollSupport: false,
      useMouseEvents: true,
      swipeDistance: 24,
      usePortrait: true,
      autoSize: true,
      flippingTime: 680,
      startPage: 0
    });

    pageFlip.on('init', function () {
      var idx = pageFlip.getCurrentPageIndex();
      hydrateWindow(idx);
      updateUI(idx);
    });

    pageFlip.on('flip', function (e) {
      var idx = (e && typeof e.data === 'number') ? e.data : pageFlip.getCurrentPageIndex();
      if (isZoomed) {
        setZoom(false);
      }
      hydrateWindow(idx);
      updateUI(idx);
    });

    pageFlip.on('changeState', function (e) {
      if (e && e.data === 'flipping') {
        coverHint.classList.remove('is-visible');
      }
    });

    pageFlip.on('changeOrientation', function () {
      updateUI(pageFlip.getCurrentPageIndex());
    });

    pageFlip.loadFromHTML(pageNodes);
  }

  function bindControls() {
    btnPrev.addEventListener('click', stepPrev);
    btnNext.addEventListener('click', stepNext);
    btnCover.addEventListener('click', function () {
      openToc(false);
      navigateToPage(0);
    });

    btnToc.addEventListener('click', function () {
      openToc(!tocDrawer.classList.contains('is-open'));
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

    document.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.keyCode === 39) {
        stepNext();
      } else if (e.key === 'ArrowLeft' || e.keyCode === 37) {
        stepPrev();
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
        var dims = computeStageDimensions();
        applyFrameBounds(dims);
        if (useFallbackReader) {
          renderFallbackSpread(currentIndex);
        } else if (pageFlip && typeof pageFlip.update === 'function') {
          pageFlip.update();
          updateUI(pageFlip.getCurrentPageIndex());
        }
      }, 150);
    });

    // Kiosk hygiene: prevent native image drag & long-press context menu
    document.addEventListener('contextmenu', function (e) {
      e.preventDefault();
    });
    document.addEventListener('dragstart', function (e) {
      e.preventDefault();
    });
  }

  function boot() {
    buildPageElements();
    buildTocDrawer();
    bindZoomPanEvents();
    bindControls();

    // Wait briefly if unpkg fallback script is still initializing
    if (typeof window.St !== 'undefined' && window.St.PageFlip) {
      initStPageFlip();
    } else {
      var checks = 0;
      var poll = window.setInterval(function () {
        checks++;
        if (typeof window.St !== 'undefined' && window.St.PageFlip) {
          window.clearInterval(poll);
          initStPageFlip();
        } else if (checks >= 25) {
          window.clearInterval(poll);
          initStPageFlip();
        }
      }, 160);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
