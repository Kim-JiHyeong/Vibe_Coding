(function () {
  const COLS = 8;
  const ROWS = 10;
  const TIME_SEC = 120;
  const MIN_DRAG_PX = 4;

  const boardEl = document.getElementById("board");
  const gridEl = document.getElementById("board-grid");
  const dragRectEl = document.getElementById("drag-rect");
  const scoreEl = document.getElementById("score");
  const timerEl = document.getElementById("timer");
  const toastEl = document.getElementById("toast");
  const overlayEl = document.getElementById("overlay");
  const finalScoreEl = document.getElementById("final-score");
  const btnRestart = document.getElementById("btn-restart");

  boardEl.style.setProperty("--cols", COLS);
  boardEl.style.setProperty("--rows", ROWS);

  let grid = [];
  let score = 0;
  let timeLeft = TIME_SEC;
  let timerId = null;
  let playing = false;

  let drag = null;

  function randApple() {
    return 1 + Math.floor(Math.random() * 9);
  }

  function initGrid() {
    grid = [];
    for (let r = 0; r < ROWS; r++) {
      const row = [];
      for (let c = 0; c < COLS; c++) row.push(randApple());
      grid.push(row);
    }
  }

  function formatTime(s) {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, "0")}`;
  }

  function showToast(msg, ms = 1200) {
    toastEl.textContent = msg;
    if (msg) clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      toastEl.textContent = "";
    }, ms);
  }

  function cellIndex(r, c) {
    return r * COLS + c;
  }

  function createCellEl(r, c) {
    const v = grid[r][c];
    const div = document.createElement("div");
    div.dataset.r = String(r);
    div.dataset.c = String(c);
    if (v == null) {
      div.className = "cell empty";
      return div;
    }
    div.className = "cell";
    const leaf = document.createElement("span");
    leaf.className = "leaf";
    div.appendChild(leaf);
    const num = document.createElement("span");
    num.className = "num";
    num.textContent = String(v);
    div.appendChild(num);
    return div;
  }

  function paintCell(r, c) {
    const el = gridEl.children[cellIndex(r, c)];
    if (!el) return;
    const v = grid[r][c];
    el.className = v == null ? "cell empty" : "cell";
    el.replaceChildren();
    el.dataset.r = String(r);
    el.dataset.c = String(c);
    if (v != null) {
      const leaf = document.createElement("span");
      leaf.className = "leaf";
      el.appendChild(leaf);
      const num = document.createElement("span");
      num.className = "num";
      num.textContent = String(v);
      el.appendChild(num);
    }
  }

  function render() {
    gridEl.replaceChildren();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        gridEl.appendChild(createCellEl(r, c));
      }
    }
  }

  function getGridPos(clientX, clientY) {
    for (const el of gridEl.querySelectorAll(".cell")) {
      const b = el.getBoundingClientRect();
      if (
        clientX >= b.left &&
        clientX <= b.right &&
        clientY >= b.top &&
        clientY <= b.bottom
      ) {
        return { r: +el.dataset.r, c: +el.dataset.c };
      }
    }
    return null;
  }

  function clientInsideBoard(cx, cy) {
    const br = boardEl.getBoundingClientRect();
    return cx >= br.left && cx <= br.right && cy >= br.top && cy <= br.bottom;
  }

  function cellsIntersectingRubber(sx, sy, ex, ey) {
    const left = Math.min(sx, ex);
    const right = Math.max(sx, ex);
    const top = Math.min(sy, ey);
    const bottom = Math.max(sy, ey);
    const seen = new Set();
    const out = [];
    for (const el of gridEl.querySelectorAll(".cell")) {
      const b = el.getBoundingClientRect();
      if (b.right <= left || b.left >= right || b.bottom <= top || b.top >= bottom) {
        continue;
      }
      const r = +el.dataset.r;
      const c = +el.dataset.c;
      const key = `${r},${c}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ r, c, v: grid[r][c] });
    }
    return out;
  }

  function selectedCellsDuringDrag() {
    const { sx, sy, ex, ey } = drag;
    let list = cellsIntersectingRubber(sx, sy, ex, ey);
    if (list.length === 0) {
      const p = getGridPos(sx, sy);
      if (p) list = [{ r: p.r, c: p.c, v: grid[p.r][p.c] }];
    }
    return list;
  }

  function updateDragRect() {
    const { sx, sy, ex, ey } = drag;
    const br = boardEl.getBoundingClientRect();
    const l = Math.min(sx, ex) - br.left;
    const t = Math.min(sy, ey) - br.top;
    const w = Math.abs(ex - sx);
    const h = Math.abs(ey - sy);
    dragRectEl.style.left = `${l}px`;
    dragRectEl.style.top = `${t}px`;
    dragRectEl.style.width = `${w}px`;
    dragRectEl.style.height = `${h}px`;
    dragRectEl.classList.remove("hidden");
  }

  function hideDragRect() {
    dragRectEl.classList.add("hidden");
  }

  function updateSelectionHighlight(cellList) {
    const inSel = new Set(cellList.map((x) => `${x.r},${x.c}`));
    for (const el of gridEl.querySelectorAll(".cell")) {
      const r = +el.dataset.r;
      const c = +el.dataset.c;
      el.classList.toggle("selected", inSel.has(`${r},${c}`));
    }
  }

  function clearSelectionHighlight() {
    gridEl.querySelectorAll(".cell.selected").forEach((el) => {
      el.classList.remove("selected");
    });
  }

  function cellVal(v) {
    return v == null ? 0 : v;
  }

  function tryClearSelection(cells) {
    const sum = cells.reduce((s, x) => s + cellVal(x.v), 0);
    if (sum !== 10) {
      cells.forEach(({ r, c }) => {
        const el = gridEl.children[cellIndex(r, c)];
        if (el) {
          el.classList.add("shake");
          el.addEventListener(
            "animationend",
            () => el.classList.remove("shake"),
            { once: true }
          );
        }
      });
      showToast(`합이 ${sum}입니다. 정확히 10이어야 해요.`);
      return;
    }

    let gained = 0;
    const cleared = [];
    cells.forEach(({ r, c }) => {
      if (grid[r][c] == null) return;
      gained += 1;
      cleared.push({ r, c });
      const el = gridEl.children[cellIndex(r, c)];
      if (el) el.classList.add("pop");
      grid[r][c] = null;
    });

    if (gained === 0) {
      showToast("선택한 칸에 사과가 없어요.");
      return;
    }

    score += gained;
    scoreEl.textContent = String(score);
    showToast("팡! +" + gained, 800);

    setTimeout(() => {
      cleared.forEach(({ r, c }) => paintCell(r, c));
    }, 280);
  }

  function onPointerDown(e) {
    if (!playing) return;
    if (!clientInsideBoard(e.clientX, e.clientY)) return;
    e.preventDefault();
    drag = {
      sx: e.clientX,
      sy: e.clientY,
      ex: e.clientX,
      ey: e.clientY,
      pointerId: e.pointerId,
    };
    boardEl.setPointerCapture(e.pointerId);
    updateDragRect();
    updateSelectionHighlight(selectedCellsDuringDrag());
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    drag.ex = e.clientX;
    drag.ey = e.clientY;
    updateDragRect();
    updateSelectionHighlight(selectedCellsDuringDrag());
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    boardEl.releasePointerCapture(e.pointerId);
    const { sx, sy, ex, ey } = drag;
    drag = null;
    hideDragRect();
    clearSelectionHighlight();

    const w = Math.abs(ex - sx);
    const h = Math.abs(ey - sy);
    if (w < MIN_DRAG_PX && h < MIN_DRAG_PX) return;

    const cells = cellsIntersectingRubber(sx, sy, ex, ey);
    if (cells.length === 0) return;

    tryClearSelection(cells);
  }

  function onPointerCancel(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    try {
      boardEl.releasePointerCapture(e.pointerId);
    } catch (_) {}
    drag = null;
    hideDragRect();
    clearSelectionHighlight();
  }

  function tick() {
    timeLeft -= 1;
    timerEl.textContent = formatTime(timeLeft);
    if (timeLeft <= 0) endGame();
  }

  function endGame() {
    playing = false;
    if (timerId) clearInterval(timerId);
    timerId = null;
    finalScoreEl.textContent = String(score);
    overlayEl.classList.remove("hidden");
    overlayEl.setAttribute("aria-hidden", "false");
  }

  function startGame() {
    overlayEl.classList.add("hidden");
    overlayEl.setAttribute("aria-hidden", "true");
    score = 0;
    timeLeft = TIME_SEC;
    scoreEl.textContent = "0";
    timerEl.textContent = formatTime(timeLeft);
    initGrid();
    render();
    hideDragRect();
    playing = true;
    if (timerId) clearInterval(timerId);
    timerId = setInterval(tick, 1000);
  }

  boardEl.addEventListener("pointerdown", onPointerDown);
  boardEl.addEventListener("pointermove", onPointerMove);
  boardEl.addEventListener("pointerup", onPointerUp);
  boardEl.addEventListener("pointercancel", onPointerCancel);

  btnRestart.addEventListener("click", startGame);

  startGame();
})();
