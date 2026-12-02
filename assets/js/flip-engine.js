/* Toyotetsu Türkiye 25. Yıl Kitabı — Self-Contained 3D Hardcover Page-Flip Engine (ES2018, file:// UNC safe) */
(function (global) {
  'use strict';

  function FlipBookEngine(container, options) {
    this.container = container;
    this.opts = options || {};
    this.totalPages = this.opts.totalPages || 278;
    this.lastIndex = this.totalPages - 1;
    this.maxSpread = Math.ceil((this.totalPages - 2) / 2) + 1; // 139 for 278 pages
    this.pageUrlFn = this.opts.pageUrl || function (i) {
      var s = String(i);
      while (s.length < 3) { s = '0' + s; }
      return './pages/p' + s + '.webp';
    };

    this.pageW = this.opts.pageWidth || 480;
    this.pageH = this.opts.pageHeight || 560;
    this.portrait = Boolean(this.opts.portrait);

    this.currentIndex = 0;
    this.currentSpread = 0;

    this.listeners = { flip: [] };
    this.cache = {};
    this.pinned = { 0: true, 1: true, 2: true, 275: true, 276: true, 277: true };

    this.anim = null;
    this.drag = null;
    this.peekSide = null;
    this.isTurning = false;
    this.turnDirection = 0; // +1 forward, -1 backward
    this.turnFromSpread = 0;
    this.turnToSpread = 0;
    this.turnFromIndex = 0;
    this.turnToIndex = 0;
    this.turnProgress = 0;

    this._buildDom();
    this._bindInteractions();
    this.resize(this.pageW, this.pageH, this.portrait);
    this._renderIdle();
    this.preloadAround(0);
  }

  FlipBookEngine.prototype.on = function (eventName, fn) {
    if (this.listeners[eventName] && typeof fn === 'function') {
      this.listeners[eventName].push(fn);
    }
  };

  FlipBookEngine.prototype._emit = function (eventName, payload) {
    var list = this.listeners[eventName] || [];
    var i;
    for (i = 0; i < list.length; i++) {
      list[i](payload);
    }
  };

  FlipBookEngine.prototype.indexToSpread = function (idx) {
    if (idx <= 0) {
      return 0;
    }
    if (idx >= this.lastIndex) {
      return this.maxSpread;
    }
    return Math.ceil(idx / 2);
  };

  FlipBookEngine.prototype.spreadPages = function (spreadIdx) {
    if (spreadIdx <= 0) {
      return { left: null, right: 0 };
    }
    if (spreadIdx >= this.maxSpread) {
      return { left: this.lastIndex, right: null };
    }
    var leftIdx = spreadIdx * 2 - 1;
    var rightIdx = spreadIdx * 2;
    return {
      left: leftIdx <= this.lastIndex ? leftIdx : null,
      right: rightIdx <= this.lastIndex ? rightIdx : null
    };
  };

  FlipBookEngine.prototype.getCurrentPageIndex = function () {
    return this.currentIndex;
  };

  FlipBookEngine.prototype.isPortrait = function () {
    return this.portrait;
  };

  FlipBookEngine.prototype._buildDom = function () {
    this.container.innerHTML = '';

    this.stageEl = document.createElement('div');
    this.stageEl.className = 'fb-stage';

    this.bookEl = document.createElement('div');
    this.bookEl.className = 'fb-book';

    // Left slot
    this.slotLeft = document.createElement('div');
    this.slotLeft.className = 'fb-slot fb-slot-left';
    this.imgLeft = this._createImg();
    this.gutterLeft = this._createDiv('fb-gutter fb-gutter-left');
    this.stackLeft = this._createDiv('fb-edge-stack-left');
    this.shadowLeft = this._createDiv('fb-under-shadow');
    this.slotLeft.appendChild(this.imgLeft);
    this.slotLeft.appendChild(this.gutterLeft);
    this.slotLeft.appendChild(this.stackLeft);
    this.slotLeft.appendChild(this.shadowLeft);

    // Right slot
    this.slotRight = document.createElement('div');
    this.slotRight.className = 'fb-slot fb-slot-right';
    this.imgRight = this._createImg();
    this.gutterRight = this._createDiv('fb-gutter fb-gutter-right');
    this.stackRight = this._createDiv('fb-edge-stack-right');
    this.shadowRight = this._createDiv('fb-under-shadow');
    this.slotRight.appendChild(this.imgRight);
    this.slotRight.appendChild(this.gutterRight);
    this.slotRight.appendChild(this.stackRight);
    this.slotRight.appendChild(this.shadowRight);

    // Turning 3D leaf
    this.leafEl = document.createElement('div');
    this.leafEl.className = 'fb-leaf';

    this.faceFront = document.createElement('div');
    this.faceFront.className = 'fb-face fb-face-front';
    this.imgLeafFront = this._createImg();
    this.gutterLeafFront = this._createDiv('fb-gutter fb-gutter-right');
    this.lightLeafFront = this._createDiv('fb-lighting');
    this.faceFront.appendChild(this.imgLeafFront);
    this.faceFront.appendChild(this.gutterLeafFront);
    this.faceFront.appendChild(this.lightLeafFront);

    this.faceBack = document.createElement('div');
    this.faceBack.className = 'fb-face fb-face-back';
    this.imgLeafBack = this._createImg();
    this.gutterLeafBack = this._createDiv('fb-gutter fb-gutter-left');
    this.lightLeafBack = this._createDiv('fb-lighting');
    this.faceBack.appendChild(this.imgLeafBack);
    this.faceBack.appendChild(this.gutterLeafBack);
    this.faceBack.appendChild(this.lightLeafBack);

    this.leafEl.appendChild(this.faceFront);
    this.leafEl.appendChild(this.faceBack);

    this.bookEl.appendChild(this.slotLeft);
    this.bookEl.appendChild(this.slotRight);
    this.bookEl.appendChild(this.leafEl);
    this.stageEl.appendChild(this.bookEl);
    this.container.appendChild(this.stageEl);
  };

  FlipBookEngine.prototype._createDiv = function (cls) {
    var d = document.createElement('div');
    d.className = cls;
    return d;
  };

  FlipBookEngine.prototype._createImg = function () {
    var img = document.createElement('img');
    img.className = 'fb-img';
    img.setAttribute('draggable', 'false');
    img.alt = '';
    return img;
  };

  FlipBookEngine.prototype.resize = function (pageW, pageH, portrait) {
    this.pageW = pageW;
    this.pageH = pageH;
    this.portrait = Boolean(portrait);

    var stageW = this.portrait ? pageW : pageW * 2;
    this.stageEl.style.width = stageW + 'px';
    this.stageEl.style.height = pageH + 'px';

    if (this.portrait) {
      this.stageEl.classList.add('is-portrait');
      this.stageEl.classList.remove('is-landscape');
    } else {
      this.stageEl.classList.add('is-landscape');
      this.stageEl.classList.remove('is-portrait');
    }

    if (!this.isTurning) {
      this._renderIdle();
    }
  };

  FlipBookEngine.prototype._styleSlot = function (slotEl, imgEl, pageIdx) {
    if (pageIdx === null || pageIdx === undefined || pageIdx < 0 || pageIdx > this.lastIndex) {
      slotEl.style.visibility = 'hidden';
      slotEl.style.pointerEvents = 'none';
      slotEl.classList.remove('is-cover', 'is-endpaper', 'is-front-cover', 'is-back-cover', 'has-stack');
      return;
    }
    slotEl.style.visibility = 'visible';
    slotEl.style.pointerEvents = 'auto';
    slotEl.classList.remove('is-cover', 'is-endpaper', 'is-front-cover', 'is-back-cover', 'has-stack');

    if (pageIdx === 0) {
      slotEl.classList.add('is-cover', 'is-front-cover');
      imgEl.alt = 'Toyotetsu Türkiye 25. Yıl Kitabı — Ön Kapak';
    } else if (pageIdx === this.lastIndex) {
      slotEl.classList.add('is-cover', 'is-back-cover');
      imgEl.alt = 'Toyotetsu Türkiye 25. Yıl Kitabı — Arka Kapak';
    } else if (pageIdx === 1 || pageIdx === this.lastIndex - 1) {
      slotEl.classList.add('is-endpaper');
      imgEl.alt = 'İç Kapak';
    } else {
      slotEl.classList.add('has-stack');
      imgEl.alt = 'Sayfa ' + (pageIdx - 1);
    }

    var targetSrc = this.pageUrlFn(pageIdx);
    if (imgEl.getAttribute('data-url') !== targetSrc) {
      imgEl.setAttribute('data-url', targetSrc);
      imgEl.src = targetSrc;
    }
  };

  FlipBookEngine.prototype._styleFace = function (faceEl, imgEl, pageIdx) {
    faceEl.classList.remove('is-cover', 'is-endpaper', 'is-front-cover', 'is-back-cover');
    if (pageIdx === 0) {
      faceEl.classList.add('is-cover', 'is-front-cover');
    } else if (pageIdx === this.lastIndex) {
      faceEl.classList.add('is-cover', 'is-back-cover');
    } else if (pageIdx === 1 || pageIdx === this.lastIndex - 1) {
      faceEl.classList.add('is-endpaper');
    }
    var targetSrc = this.pageUrlFn(pageIdx);
    if (imgEl.getAttribute('data-url') !== targetSrc) {
      imgEl.setAttribute('data-url', targetSrc);
      imgEl.src = targetSrc;
    }
  };

  FlipBookEngine.prototype._bookShiftPercent = function (spreadIdx) {
    if (this.portrait) {
      return 0;
    }
    if (spreadIdx <= 0) {
      return -25;
    }
    if (spreadIdx >= this.maxSpread) {
      return 25;
    }
    return 0;
  };

  FlipBookEngine.prototype._renderIdle = function () {
    this.leafEl.style.display = 'none';
    this.shadowLeft.style.opacity = '0';
    this.shadowRight.style.opacity = '0';

    if (this.portrait) {
      this.bookEl.style.transform = 'translateX(0%)';
      this.slotLeft.style.visibility = 'hidden';
      this.slotLeft.style.pointerEvents = 'none';
      this.slotRight.style.left = '0';
      this.slotRight.style.width = '100%';
      this._styleSlot(this.slotRight, this.imgRight, this.currentIndex);
    } else {
      this.slotLeft.style.left = '0';
      this.slotLeft.style.width = '50%';
      this.slotRight.style.left = '50%';
      this.slotRight.style.width = '50%';
      this.currentSpread = this.indexToSpread(this.currentIndex);
      var sp = this.spreadPages(this.currentSpread);
      this._styleSlot(this.slotLeft, this.imgLeft, sp.left);
      this._styleSlot(this.slotRight, this.imgRight, sp.right);
      this.bookEl.style.transform = 'translateX(' + this._bookShiftPercent(this.currentSpread) + '%)';
    }
  };

  FlipBookEngine.prototype._beginTurn = function (dir) {
    if (this.portrait) {
      var nextP = this.currentIndex + dir;
      if (nextP < 0 || nextP > this.lastIndex) {
        return false;
      }
      this.isTurning = true;
      this.turnDirection = dir;
      this.turnFromIndex = this.currentIndex;
      this.turnToIndex = nextP;
      this.turnProgress = dir > 0 ? 0 : 1;

      this.leafEl.style.display = 'block';
      this.leafEl.style.left = '0';
      this.leafEl.style.width = '100%';
      this.leafEl.style.transformOrigin = 'left center';

      if (dir > 0) {
        this._styleSlot(this.slotRight, this.imgRight, nextP);
        this._styleFace(this.faceFront, this.imgLeafFront, this.currentIndex);
        this._styleFace(this.faceBack, this.imgLeafBack, nextP);
      } else {
        this._styleSlot(this.slotRight, this.imgRight, this.currentIndex);
        this._styleFace(this.faceFront, this.imgLeafFront, nextP);
        this._styleFace(this.faceBack, this.imgLeafBack, this.currentIndex);
      }
      this._applyTurnFrame(this.turnProgress);
      return true;
    }

    var nextS = this.currentSpread + dir;
    if (nextS < 0 || nextS > this.maxSpread) {
      return false;
    }

    this.isTurning = true;
    this.turnDirection = dir;
    this.turnFromSpread = this.currentSpread;
    this.turnToSpread = nextS;
    this.turnProgress = dir > 0 ? 0 : 1;

    this.leafEl.style.display = 'block';
    this.leafEl.style.left = '50%';
    this.leafEl.style.width = '50%';
    this.leafEl.style.transformOrigin = 'left center';

    if (dir > 0) {
      var curSp = this.spreadPages(this.currentSpread);
      var nxtSp = this.spreadPages(nextS);
      this._styleSlot(this.slotLeft, this.imgLeft, curSp.left);
      this._styleSlot(this.slotRight, this.imgRight, nxtSp.right);
      this._styleFace(this.faceFront, this.imgLeafFront, curSp.right);
      this._styleFace(this.faceBack, this.imgLeafBack, nxtSp.left);
      this.preloadAround(nxtSp.left !== null ? nxtSp.left : nxtSp.right);
    } else {
      var prevSp = this.spreadPages(nextS);
      var nowSp = this.spreadPages(this.currentSpread);
      this._styleSlot(this.slotLeft, this.imgLeft, prevSp.left);
      this._styleSlot(this.slotRight, this.imgRight, nowSp.right);
      this._styleFace(this.faceFront, this.imgLeafFront, prevSp.right);
      this._styleFace(this.faceBack, this.imgLeafBack, nowSp.left);
      this.preloadAround(prevSp.left !== null ? prevSp.left : prevSp.right);
    }

    this._applyTurnFrame(this.turnProgress);
    return true;
  };

  FlipBookEngine.prototype._applyTurnFrame = function (t) {
    var clamped = Math.max(0, Math.min(1, t));
    this.turnProgress = clamped;
    var angle = -180 * clamped;
    this.leafEl.style.transform = 'rotateY(' + angle.toFixed(3) + 'deg)';

    // Dynamic lighting & cast shadow
    var peak = Math.sin(Math.PI * clamped);
    if (clamped < 0.5) {
      this.lightLeafFront.style.background = 'linear-gradient(to left, rgba(0,0,0,' + (0.28 * peak).toFixed(3) + '), rgba(255,255,255,' + (0.08 * peak).toFixed(3) + '))';
      this.lightLeafBack.style.background = 'none';
      this.shadowRight.style.opacity = (0.45 * (1 - clamped * 1.4)).toFixed(3);
      this.shadowLeft.style.opacity = '0';
    } else {
      this.lightLeafFront.style.background = 'none';
      this.lightLeafBack.style.background = 'linear-gradient(to right, rgba(0,0,0,' + (0.26 * peak).toFixed(3) + '), rgba(255,255,255,' + (0.08 * peak).toFixed(3) + '))';
      this.shadowLeft.style.opacity = (0.45 * ((clamped - 0.5) * 1.4)).toFixed(3);
      this.shadowRight.style.opacity = '0';
    }

    if (!this.portrait) {
      var shiftStart = this._bookShiftPercent(this.turnDirection > 0 ? this.turnFromSpread : this.turnToSpread);
      var shiftEnd = this._bookShiftPercent(this.turnDirection > 0 ? this.turnToSpread : this.turnFromSpread);
      var shift = shiftStart + (shiftEnd - shiftStart) * clamped;
      this.bookEl.style.transform = 'translateX(' + shift.toFixed(3) + '%)';
    }
  };

  FlipBookEngine.prototype._finishTurn = function (commit) {
    this.isTurning = false;
    if (commit) {
      if (this.portrait) {
        this.currentIndex = this.turnToIndex;
      } else {
        this.currentSpread = this.turnToSpread;
        var sp = this.spreadPages(this.currentSpread);
        this.currentIndex = sp.left !== null ? sp.left : sp.right;
      }
      this._renderIdle();
      this.preloadAround(this.currentIndex);
      this._emit('flip', { data: this.currentIndex });
    } else {
      this._renderIdle();
    }
  };

  FlipBookEngine.prototype._animateTo = function (targetT, commitOnEnd, durationMs) {
    var self = this;
    if (self.anim) {
      global.cancelAnimationFrame(self.anim);
      self.anim = null;
    }
    var startT = self.turnProgress;
    var delta = targetT - startT;
    var dur = Math.max(160, durationMs || Math.round(620 * Math.abs(delta)));
    var startTime = null;

    function step(ts) {
      if (!startTime) {
        startTime = ts;
      }
      var elapsed = ts - startTime;
      var ratio = Math.min(1, elapsed / dur);
      var eased = 1 - Math.pow(1 - ratio, 3);
      self._applyTurnFrame(startT + delta * eased);

      if (ratio < 1) {
        self.anim = global.requestAnimationFrame(step);
      } else {
        self.anim = null;
        self._finishTurn(commitOnEnd);
      }
    }

    self.anim = global.requestAnimationFrame(step);
  };

  FlipBookEngine.prototype._snapActiveAnim = function () {
    if (this.anim) {
      global.cancelAnimationFrame(this.anim);
      this.anim = null;
    }
    if (this.isTurning) {
      var commit = this.turnDirection > 0 ? (this.turnProgress > 0.25) : (this.turnProgress < 0.75);
      this._finishTurn(commit);
    }
  };

  FlipBookEngine.prototype.flipNext = function () {
    this._snapActiveAnim();
    if (this._beginTurn(1)) {
      this._animateTo(1, true, 650);
    }
  };

  FlipBookEngine.prototype.flipPrev = function () {
    this._snapActiveAnim();
    if (this._beginTurn(-1)) {
      this._animateTo(0, true, 650);
    }
  };

  FlipBookEngine.prototype.goToPage = function (idx, animate) {
    var targetIdx = Math.max(0, Math.min(this.lastIndex, idx));
    this._snapActiveAnim();

    var targetSpread = this.indexToSpread(targetIdx);
    if (animate && !this.portrait && Math.abs(targetSpread - this.currentSpread) === 1) {
      if (targetSpread > this.currentSpread) {
        this.flipNext();
      } else {
        this.flipPrev();
      }
      return;
    }

    var self = this;
    this.preloadAround(targetIdx, [targetIdx - 1, targetIdx, targetIdx + 1], function () {
      self.currentIndex = targetIdx;
      self.currentSpread = targetSpread;
      self._renderIdle();
      self._emit('flip', { data: self.currentIndex });
    });
  };

  FlipBookEngine.prototype.preloadAround = function (centerIdx, waitList, onReady) {
    var keepMin = Math.max(0, centerIdx - 12);
    var keepMax = Math.min(this.lastIndex, centerIdx + 14);
    var loadMin = Math.max(0, centerIdx - 4);
    var loadMax = Math.min(this.lastIndex, centerIdx + 6);
    var k;

    for (k in this.cache) {
      if (Object.prototype.hasOwnProperty.call(this.cache, k)) {
        var num = parseInt(k, 10);
        if (!this.pinned[num] && (num < keepMin || num > keepMax)) {
          delete this.cache[k];
        }
      }
    }

    var i;
    for (i = 0; i < this.totalPages; i++) {
      if (this.pinned[i] || (i >= loadMin && i <= loadMax)) {
        if (!this.cache[i]) {
          var im = new Image();
          im.src = this.pageUrlFn(i);
          this.cache[i] = im;
        }
      }
    }

    if (!onReady) {
      return;
    }

    var targets = waitList || [centerIdx];
    var pending = 0;
    var doneFlag = false;

    function finish() {
      if (doneFlag) {
        return;
      }
      doneFlag = true;
      onReady();
    }

    for (i = 0; i < targets.length; i++) {
      var ti = targets[i];
      if (ti < 0 || ti > this.lastIndex) {
        continue;
      }
      if (!this.cache[ti]) {
        var pre = new Image();
        pre.src = this.pageUrlFn(ti);
        this.cache[ti] = pre;
      }
      var cached = this.cache[ti];
      if (!cached.complete || cached.naturalWidth === 0) {
        pending++;
        (function (imgObj) {
          var doneOne = function () {
            imgObj.removeEventListener('load', doneOne);
            imgObj.removeEventListener('error', doneOne);
            pending--;
            if (pending <= 0) {
              finish();
            }
          };
          imgObj.addEventListener('load', doneOne);
          imgObj.addEventListener('error', doneOne);
        })(cached);
      }
    }

    if (pending === 0) {
      finish();
    } else {
      global.setTimeout(finish, 250);
    }
  };

  FlipBookEngine.prototype._bindInteractions = function () {
    var self = this;

    function getSideFromClientX(clientX) {
      var rect = self.bookEl.getBoundingClientRect();
      var relX = clientX - rect.left;
      if (self.portrait) {
        return relX >= rect.width * 0.42 ? 'right' : 'left';
      }
      if (self.currentSpread <= 0) {
        return 'right';
      }
      if (self.currentSpread >= self.maxSpread) {
        return 'left';
      }
      return relX >= rect.width * 0.5 ? 'right' : 'left';
    }

    function startDrag(clientX, clientY) {
      if (self.anim) {
        self._snapActiveAnim();
      }
      var side = getSideFromClientX(clientX);
      var dir = side === 'right' ? 1 : -1;
      if (dir === 1 && ((self.portrait && self.currentIndex >= self.lastIndex) || (!self.portrait && self.currentSpread >= self.maxSpread))) {
        return;
      }
      if (dir === -1 && ((self.portrait && self.currentIndex <= 0) || (!self.portrait && self.currentSpread <= 0))) {
        return;
      }
      self.drag = {
        side: side,
        dir: dir,
        startX: clientX,
        startY: clientY,
        lastX: clientX,
        lastTime: Date.now(),
        startedTurn: false,
        moved: 0
      };
    }

    function moveDrag(clientX, clientY) {
      if (!self.drag) {
        return;
      }
      var dx = clientX - self.drag.startX;
      var dy = clientY - self.drag.startY;
      self.drag.moved = Math.max(self.drag.moved, Math.sqrt(dx * dx + dy * dy));
      self.drag.lastX = clientX;
      self.drag.lastTime = Date.now();

      if (!self.drag.startedTurn) {
        if (self.drag.moved < 8) {
          return;
        }
        if (!self._beginTurn(self.drag.dir)) {
          self.drag = null;
          return;
        }
        self.drag.startedTurn = true;
      }

      var t;
      if (self.drag.dir > 0) {
        t = Math.max(0.02, Math.min(0.98, -dx / Math.max(160, self.pageW)));
      } else {
        t = Math.max(0.02, Math.min(0.98, 1 - dx / Math.max(160, self.pageW)));
      }
      self._applyTurnFrame(t);
    }

    function endDrag(clientX) {
      if (!self.drag) {
        return;
      }
      var d = self.drag;
      self.drag = null;

      if (!d.startedTurn) {
        // Simple tap/click on left or right page
        if (d.moved < 10) {
          if (d.dir > 0) {
            self.flipNext();
          } else {
            self.flipPrev();
          }
        }
        return;
      }

      var dx = clientX - d.startX;
      if (d.dir > 0) {
        var commitFwd = self.turnProgress > 0.22 || dx < -48;
        self._animateTo(commitFwd ? 1 : 0, commitFwd, 460);
      } else {
        var commitBack = self.turnProgress < 0.78 || dx > 48;
        self._animateTo(commitBack ? 0 : 1, commitBack, 460);
      }
    }

    self.stageEl.addEventListener('mousedown', function (e) {
      if (e.button !== 0) {
        return;
      }
      e.preventDefault();
      startDrag(e.clientX, e.clientY);
    });

    global.addEventListener('mousemove', function (e) {
      if (self.drag) {
        moveDrag(e.clientX, e.clientY);
      }
    });

    global.addEventListener('mouseup', function (e) {
      if (self.drag) {
        endDrag(e.clientX);
      }
    });

    self.stageEl.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) {
        return;
      }
      startDrag(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });

    global.addEventListener('touchmove', function (e) {
      if (!self.drag || !e.touches || e.touches.length !== 1) {
        return;
      }
      moveDrag(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });

    global.addEventListener('touchend', function (e) {
      if (!self.drag) {
        return;
      }
      var endX = self.drag.lastX;
      if (e.changedTouches && e.changedTouches.length > 0) {
        endX = e.changedTouches[0].clientX;
      }
      endDrag(endX);
    }, { passive: true });
  };

  global.FlipBookEngine = FlipBookEngine;
})(window);
