// solitude.js - BLOCK 1 / 9: KONFIGURATION, GAME_TEXTS, WORTFARBEN & MATRIX
"use strict";

const DEFAULT_TIMEOUT_SEC = 30;
const USE_SOUND_FILES = true;
const STATS_STORAGE_KEY = "solitude_match_history_v1";

const GAME_TEXTS = {
  matchStart:    (cols, rows, p) => `Partie gestartet (${cols}×${rows}). ${p} beginnt.`,
  turnMove:      (p) => `${p} ist am Zug – bitte Figur ziehen.`,
  turnRemove:    (p, from, to) => `${p} zieht von ${from} auf ${to} – bitte freies Feld entfernen.`,
  moveOnly:      (turn, p, from, to) => `Zug ${turn}: ${p} zieht von ${from} auf ${to}.`,
  moveAndRemove: (turn, p, from, to, rem) => `Zug ${turn}: ${p} zieht von ${from} auf ${to} und entfernt ${rem}.`,
  isolatedStart: (p) => `${p} ist isoliert und scheidet aus!`,
  isolatedOther: (turn, p, victim) => `Zug ${turn}: ${p} hat ${victim} isoliert.`,
  isolatedSelf:  (turn, p) => `Zug ${turn}: ${p} hat sich selbst isoliert.`,
  winner:        (p, turns) => `\u{1F3C6} ${p} gewinnt nach ${turns} Zügen!`,
  timeoutAuto:   (p) => `Zeit abgelaufen: Automatischer Zug für ${p} ausgeführt!`,
  playerLeftBot: (oldName) => `${oldName} ist ausgestiegen – Bot übernimmt!`
};

const PLAYER_PALETTE = new Array(
  { id: 0, name: "ROT",    color: "red",            textColor: "red",            stroke: "black" },
  { id: 1, name: "BLAU",   color: "dodgerblue",     textColor: "dodgerblue",     stroke: "black" },
  { id: 2, name: "GRÜN",   color: "MediumSeaGreen", textColor: "MediumSeaGreen", stroke: "black" },
  { id: 3, name: "ORANGE", color: "orange",         textColor: "orange",         stroke: "black" }
);

const BOARD_MATRIX = {
  2: {
    standard: { cols: 8, rows: 6, starts: new Array({ r: 2, c: 0 }, { r: 3, c: 7 }) },
    blitz:    { cols: 5, rows: 5, starts: new Array({ r: 2, c: 0 }, { r: 2, c: 4 }) }
  },
  3: {
    standard: { cols: 8, rows: 8, starts: new Array({ r: 3, c: 0 }, { r: 4, c: 7 }, { r: 0, c: 3 }) },
    blitz:    { cols: 6, rows: 6, starts: new Array({ r: 2, c: 0 }, { r: 3, c: 5 }, { r: 0, c: 2 }) }
  },
  4: {
    standard: { cols: 9, rows: 9, starts: new Array({ r: 4, c: 0 }, { r: 4, c: 8 }, { r: 0, c: 4 }, { r: 8, c: 4 }) },
    blitz:    { cols: 7, rows: 7, starts: new Array({ r: 3, c: 0 }, { r: 3, c: 6 }, { r: 0, c: 3 }, { r: 6, c: 3 }) }
  }
};

function getMatrixEntry(playerCount) {
  if (playerCount === 3) return BOARD_MATRIX[3];
  if (playerCount === 4) return BOARD_MATRIX[4];
  return BOARD_MATRIX[2];
}

function computeCustomStarts(playerCount, cols, rows) {
  const leftR = Math.floor((rows - 1) / 2);
  const rightR = rows - 1 - leftR;
  const topC = Math.floor((cols - 1) / 2);
  const bottomC = cols - 1 - topC;

  if (playerCount === 2) {
    return new Array(
      { r: leftR, c: 0 },
      { r: rightR, c: cols - 1 }
    );
  }
  if (playerCount === 3) {
    return new Array(
      { r: leftR, c: 0 },
      { r: rightR, c: cols - 1 },
      { r: 0, c: topC }
    );
  }
  return new Array(
    { r: leftR, c: 0 },
    { r: rightR, c: cols - 1 },
    { r: 0, c: topC },
    { r: rows - 1, c: bottomC }
  );
}

function colToLetter(colIdx) {
  return String.fromCharCode(65 + colIdx);
}

function formatCoord(colIdx, rowIdx) {
  return colToLetter(colIdx) + String(GameState.rows - rowIdx);
}

// solitude.js - BLOCK 2 / 9: SOUND-MANAGER, SPIELZUSTAND & ZUG-TIMER
"use strict";

const SoundManager = {
  muted: localStorage.getItem("solitude_muted") === "true",
  files: {
    "piece-move": "sounds/piece-move.mp3",
    "tile-remove": "sounds/tile-remove.mp3",
    "player-isolated": "sounds/player-isolated.mp3",
    "player-win": "sounds/player-win.mp3"
  },
  activeAudios: new Set(),

  init() {
    this.updateUI();
  },

  toggle() {
    this.setMuted(!this.muted);
  },

  setMuted(flag) {
    this.muted = Boolean(flag);
    localStorage.setItem("solitude_muted", String(this.muted));
    if (this.muted) {
      this.activeAudios.forEach((a) => {
        try {
          a.pause();
          a.currentTime = 0;
        } catch (_) {}
      });
      this.activeAudios.clear();
    }
    this.updateUI();
  },

  updateUI() {
    const btn = document.getElementById("soundToggleBtn");
    if (btn) {
      btn.textContent = this.muted ? "\u{1F507}" : "\u{1F50A}";
    }
  },

  play(eventName, fromRemote = false) {
    if (!fromRemote && typeof Network !== "undefined" && Network.role === "host") {
      Network.broadcastSound(eventName);
    }
    if (this.muted || !USE_SOUND_FILES) return;
    const src = Object.prototype.hasOwnProperty.call(this.files, eventName) ? this.files[eventName] : null;
    if (!src) return;
    try {
      const audio = new Audio(src);
      this.activeAudios.add(audio);
      audio.addEventListener("ended", () => this.activeAudios.delete(audio));
      audio.addEventListener("error", () => this.activeAudios.delete(audio));
      audio.play().catch(() => {});
    } catch (_) {}
  }
};

const GameState = {
  cols: 8,
  rows: 6,
  presetName: "standard",
  fixedStarts: true,
  useTimer: false,
  timerSec: DEFAULT_TIMEOUT_SEC,
  cells: new Array(),
  players: new Array(),
  currentTurn: -1,
  phase: "idle",
  turnCounter: 0,
  pendingMove: null,
  validMoves: new Array(),
  validRemovals: new Array(),
  logs: new Array(),
  winnerSlot: null
};

const TurnTimer = {
  intervalId: null,
  remainingSec: DEFAULT_TIMEOUT_SEC,

  stop() {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  },

  updateUI() {
    const badge = document.getElementById("turnTimerBadge");
    if (!badge) return;
    if (!GameState.useTimer) {
      badge.classList.add("hidden");
      return;
    }
    badge.classList.remove("hidden");
    badge.textContent = this.remainingSec + "s";
    badge.classList.toggle("urgent", this.remainingSec <= 5 && this.intervalId !== null);
  },

  start(player) {
    this.stop();
    this.remainingSec = GameState.timerSec || DEFAULT_TIMEOUT_SEC;
    this.updateUI();

    if (!GameState.useTimer || !player || player.type === "bot" || player.eliminated || GameState.winnerSlot !== null) {
      return;
    }

    this.intervalId = setInterval(() => {
      if (GameState.winnerSlot !== null) return;
      this.remainingSec -= 1;
      this.updateUI();
      if (this.remainingSec <= 0) {
        this.stop();
        this.onTimeout(player);
      }
    }, 1000);
  },

  onTimeout(player) {
    if (!Network.isHostOrLocal()) return;
    if (GameState.currentTurn !== player.slot) return;
    addLog(player.color, GAME_TEXTS.timeoutAuto(player.name));
    if (typeof SolitudeBot !== "undefined") {
      SolitudeBot.playFullTurn(GameState, player, handleCellAction);
    }
  }
};

// solitude.js - BLOCK 3 / 9: SPIELFELD-PRÜFUNG, MATCH-START & RUNDENBEGINN
"use strict";

function isCellOccupied(r, c, ignoreSlot = -1) {
  return GameState.players.some(
    (p) => p.type !== "empty" && p.slot !== ignoreSlot && p.r === r && p.c === c
  );
}

function computeNeighborsFor(r, c) {
  const list = new Array();
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= GameState.rows || nc < 0 || nc >= GameState.cols) continue;
      if (GameState.cells.at(nr).at(nc).removed) continue;
      if (isCellOccupied(nr, nc)) continue;
      list.push({ r: nr, c: nc });
    }
  }
  return list;
}

function computeRemovableCells() {
  const list = new Array();
  for (let r = 0; r < GameState.rows; r++) {
    for (let c = 0; c < GameState.cols; c++) {
      const cell = GameState.cells.at(r).at(c);
      if (cell.removed) continue;
      if (GameState.fixedStarts && cell.startSlot !== null) continue;
      if (isCellOccupied(r, c)) continue;
      list.push({ r, c });
    }
  }
  return list;
}

function addLog(colorObj, message) {
  const timeStr = new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  const entry = {
    color: colorObj || { color: "gold", textColor: "gold", name: "INFO" },
    text: message,
    time: timeStr
  };
  GameState.logs.unshift(entry);
  renderLogs();
}

function startNewMatch(config) {
  TurnTimer.stop();
  if (typeof SolitudeBot !== "undefined") SolitudeBot.clearTimers();

  GameState.cols = config.cols;
  GameState.rows = config.rows;
  GameState.presetName = config.presetName;
  GameState.fixedStarts = config.fixedStarts;
  GameState.useTimer = config.useTimer;
  GameState.timerSec = config.timerSec;
  GameState.turnCounter = 0;
  GameState.pendingMove = null;
  GameState.logs = new Array();
  GameState.winnerSlot = null;

  const cells = new Array();
  for (let r = 0; r < config.rows; r++) {
    const rowArr = new Array();
    for (let c = 0; c < config.cols; c++) {
      rowArr.push({
        r,
        c,
        removed: false,
        removedTurn: null,
        removedByColor: null,
        startSlot: null
      });
    }
    cells.push(rowArr);
  }

  const players = config.slots.map((slotObj, idx) => {
    const startPos = config.starts.at(idx) || { r: 0, c: idx };
    cells.at(startPos.r).at(startPos.c).startSlot = idx;
    return {
      ...slotObj,
      r: startPos.r,
      c: startPos.c,
      eliminated: false,
      movesMade: 0,
      isolations: 0
    };
  });

  GameState.cells = cells;
  GameState.players = players;

  const firstIdx = config.startPlayerMode === "random"
    ? Math.floor(Math.random() * players.length)
    : 0;
  GameState.currentTurn = firstIdx;

  addLog(
    players.at(firstIdx).color,
    GAME_TEXTS.matchStart(config.cols, config.rows, players.at(firstIdx).name)
  );
  beginPlayerTurn();
}

function beginPlayerTurn() {
  const player = GameState.players.at(GameState.currentTurn);
  if (!player || player.eliminated || player.type === "empty") {
    advanceToNextPlayer();
    return;
  }

  const moves = computeNeighborsFor(player.r, player.c);
  if (moves.length === 0) {
    player.eliminated = true;
    SoundManager.play("player-isolated");
    addLog(player.color, GAME_TEXTS.isolatedStart(player.name));
    if (checkWinner()) return;
    advanceToNextPlayer();
    return;
  }

  GameState.phase = "move";
  GameState.pendingMove = null;
  GameState.validMoves = moves;
  GameState.validRemovals = new Array();

  addLog(player.color, GAME_TEXTS.turnMove(player.name));
  renderPlayersBar();
  syncBoardFrame();
  Network.broadcastState();

  if (player.type === "bot") {
    TurnTimer.stop();
    TurnTimer.updateUI();
    if (Network.isHostOrLocal() && typeof SolitudeBot !== "undefined") {
      SolitudeBot.playFullTurn(GameState, player, handleCellAction);
    }
  } else {
    TurnTimer.start(player);
  }
}

// solitude.js - BLOCK 4 / 9: ZUG-AUSFÜHRUNG, ISOLIERUNG, SIEG & STATISTIK
"use strict";

function handleCellAction(r, c) {
  const player = GameState.players.at(GameState.currentTurn);
  if (!player || player.eliminated || GameState.winnerSlot !== null) return;

  if (!Network.isHostOrLocal()) {
    if (!isLocalControlled(player)) return;
    Network.sendToHost({ type: "CLIENT_CLICK", r, c });
    return;
  }

  if (GameState.phase === "move") {
    const valid = GameState.validMoves.some((m) => m.r === r && m.c === c);
    if (!valid) return;

    GameState.pendingMove = {
      fromR: player.r,
      fromC: player.c,
      toR: r,
      toC: c
    };
    player.r = r;
    player.c = c;
    SoundManager.play("piece-move");

    const fromStr = formatCoord(GameState.pendingMove.fromC, GameState.pendingMove.fromR);
    const toStr = formatCoord(r, c);

    const removables = computeRemovableCells();
    if (removables.length === 0) {
      GameState.turnCounter += 1;
      player.movesMade += 1;
      addLog(player.color, GAME_TEXTS.moveOnly(GameState.turnCounter, player.name, fromStr, toStr));
      GameState.pendingMove = null;
      evaluateIsolationsAndAdvance(player);
      return;
    }

    GameState.phase = "remove";
    GameState.validMoves = new Array();
    GameState.validRemovals = removables;
    addLog(player.color, GAME_TEXTS.turnRemove(player.name, fromStr, toStr));
    syncBoardFrame();
    Network.broadcastState();
  } else if (GameState.phase === "remove") {
    const valid = GameState.validRemovals.some((m) => m.r === r && m.c === c);
    if (!valid) return;

    GameState.turnCounter += 1;
    player.movesMade += 1;

    const cell = GameState.cells.at(r).at(c);
    cell.removed = true;
    cell.removedTurn = GameState.turnCounter;
    cell.removedByColor = player.color.color;
    SoundManager.play("tile-remove");

    const fromStr = formatCoord(GameState.pendingMove.fromC, GameState.pendingMove.fromR);
    const toStr = formatCoord(GameState.pendingMove.toC, GameState.pendingMove.toR);
    const remStr = formatCoord(c, r);

    addLog(
      player.color,
      GAME_TEXTS.moveAndRemove(GameState.turnCounter, player.name, fromStr, toStr, remStr)
    );

    GameState.pendingMove = null;
    GameState.validRemovals = new Array();
    evaluateIsolationsAndAdvance(player);
  }
}

function evaluateIsolationsAndAdvance(actingPlayer) {
  GameState.players.forEach((p) => {
    if (p.type === "empty" || p.eliminated) return;
    const moves = computeNeighborsFor(p.r, p.c);
    if (moves.length === 0) {
      p.eliminated = true;
      if (p.slot !== actingPlayer.slot) {
        actingPlayer.isolations += 1;
        addLog(actingPlayer.color, GAME_TEXTS.isolatedOther(GameState.turnCounter, actingPlayer.name, p.name));
      } else {
        addLog(p.color, GAME_TEXTS.isolatedSelf(GameState.turnCounter, p.name));
      }
      SoundManager.play("player-isolated");
    }
  });

  renderPlayersBar();
  syncBoardFrame();

  if (checkWinner()) return;
  advanceToNextPlayer();
}

function checkWinner() {
  const alive = GameState.players.filter((p) => p.type !== "empty" && !p.eliminated);
  if (alive.length <= 1) {
    TurnTimer.stop();
    if (typeof SolitudeBot !== "undefined") SolitudeBot.clearTimers();
    const winner = alive.at(0) || GameState.players.at(GameState.currentTurn);
    GameState.winnerSlot = winner.slot;
    GameState.phase = "gameover";
    GameState.validMoves = new Array();
    GameState.validRemovals = new Array();

    SoundManager.play("player-win");
    addLog(winner.color, GAME_TEXTS.winner(winner.name, GameState.turnCounter));
    saveMatchStatistic(winner);
    renderPlayersBar();
    syncBoardFrame();
    Network.broadcastState();
    return true;
  }
  return false;
}

function advanceToNextPlayer() {
  const N = GameState.players.length;
  for (let step = 1; step <= N; step++) {
    const nextIdx = (GameState.currentTurn + step) % N;
    const cand = GameState.players.at(nextIdx);
    if (cand && cand.type !== "empty" && !cand.eliminated) {
      GameState.currentTurn = nextIdx;
      beginPlayerTurn();
      return;
    }
  }
}

function saveMatchStatistic(winner) {
  if (!Network.isHostOrLocal()) return;
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : new Array();
    const activePlayers = GameState.players.filter((p) => p.type !== "empty");
    const dateStr = new Date().toLocaleString("de-DE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });

    const isoMap = {};
    activePlayers.forEach((p) => {
      isoMap[p.name] = p.isolations || 0;
    });

    list.push({
      nr: list.length + 1,
      partie: dateStr,
      modus: GameState.presetName,
      brett: GameState.cols + "x" + GameState.rows,
      spielerListe: activePlayers.map((p) => p.name),
      spielerString: activePlayers.map((p) => p.name).join(" - "),
      gewinner: winner.name,
      zuegeGewinner: winner.movesMade,
      zuegeGesamt: GameState.turnCounter,
      isolierungen: isoMap
    });

    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(list));
  } catch (_) {}
}

// solitude.js - BLOCK 5 / 9: UI-RENDERER, FARBIGE NAMEN, KOPIER-BUTTON & BRETT-SYNC
"use strict";

function isLocalControlled(player) {
  if (!player) return false;
  if (Network.role === "client" || Network.hostConn !== null) {
    return Boolean(Network.myPeerId && player.type === "human-remote" && player.peerId === Network.myPeerId);
  }
  if (player.type === "human-local") return true;
  if (player.type === "human-remote" && player.peerId === Network.myPeerId) return true;
  return false;
}

function syncBoardFrame() {
  const activePlayer = GameState.players.at(GameState.currentTurn);
  const interactive = Boolean(
    activePlayer &&
    !activePlayer.eliminated &&
    GameState.winnerSlot === null &&
    (GameState.phase === "move" || GameState.phase === "remove") &&
    isLocalControlled(activePlayer)
  );

  if (typeof renderSolitudeBoard === "function") {
    renderSolitudeBoard({
      cols: GameState.cols,
      rows: GameState.rows,
      cells: GameState.cells,
      players: GameState.players,
      currentTurn: GameState.currentTurn,
      phase: GameState.phase,
      validMoves: GameState.validMoves,
      validRemovals: GameState.validRemovals,
      fixedStarts: GameState.fixedStarts,
      interactive
    });
  }
}

function renderPlayersBar() {
  const bar = document.getElementById("playersBar");
  if (!bar) return;
  bar.innerHTML = "";

  GameState.players.forEach((p) => {
    if (p.type === "empty") return;
    const chip = document.createElement("div");
    chip.className = "player-chip"
      + (p.slot === GameState.currentTurn && !p.eliminated ? " active" : "")
      + (p.eliminated ? " eliminated" : "");
    chip.style.borderColor = p.slot === GameState.currentTurn && !p.eliminated ? p.color.color : "dimgray";

    const dot = document.createElement("span");
    dot.className = "player-dot";
    dot.style.background = p.color.color;

    const label = document.createElement("span");
    label.textContent = p.name + (p.eliminated ? " " + GLYPH_SKULL : "");
    label.style.color = p.color.textColor || p.color.color;

    chip.append(dot, label);
    bar.appendChild(chip);
  });
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function appendColorizedLogText(container, text) {
  container.innerHTML = "";
  const activeNames = GameState.players
    .filter((p) => p && p.name)
    .map((p) => ({ name: p.name, color: p.color.textColor || p.color.color }))
    .sort((a, b) => b.name.length - a.name.length);

  if (activeNames.length === 0) {
    container.textContent = text;
    return;
  }

  const colorMap = new Map();
  activeNames.forEach((item) => colorMap.set(item.name, item.color));
  const pattern = activeNames.map((item) => escapeRegExp(item.name)).join("|");
  const regex = new RegExp("(" + pattern + ")", "g");

  let lastIdx = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      container.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
    }
    const word = match.at(0);
    const strong = document.createElement("strong");
    strong.textContent = word;
    strong.style.color = colorMap.get(word) || "white";
    container.appendChild(strong);
    lastIdx = regex.lastIndex;
  }
  if (lastIdx < text.length) {
    container.appendChild(document.createTextNode(text.slice(lastIdx)));
  }
}

function renderLogs() {
  const latestText = document.getElementById("logLatestText");
  const latestBadge = document.getElementById("logLatestBadge");
  const toggleLabel = document.getElementById("logToggleLabel");
  const history = document.getElementById("logHistory");
  const panel = document.getElementById("logPanel");

  if (!latestText || GameState.logs.length === 0) return;

  const top = GameState.logs.at(0);
  appendColorizedLogText(latestText, "[" + top.time + "] " + top.text);
  if (latestBadge) latestBadge.style.background = top.color.color;

  const isOpen = panel.classList.contains("open");
  const arrowChar = isOpen ? "\u{25B2}" : "\u{25BC}";
  toggleLabel.textContent = arrowChar + " Verlauf (" + GameState.logs.length + ")";

  history.innerHTML = "";
  GameState.logs.forEach((entry) => {
    const row = document.createElement("div");
    row.className = "log-entry";

    const badge = document.createElement("span");
    badge.className = "log-badge";
    badge.style.background = entry.color.color;

    const txt = document.createElement("span");
    appendColorizedLogText(txt, "[" + entry.time + "] " + entry.text);

    row.append(badge, txt);
    history.appendChild(row);
  });
}

function copyProtocolToClipboard(e) {
  if (e) e.stopPropagation();
  const btn = document.getElementById("copyLogBtn");
  if (GameState.logs.length === 0) return;

  const lines = GameState.logs
    .slice()
    .reverse()
    .map((entry) => "[" + entry.time + "] " + entry.text);
  const fullText = lines.join("\n");

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(fullText).then(() => {
      if (btn) {
        const old = btn.textContent;
        btn.textContent = "Kopiert \u{2713}";
        setTimeout(() => { btn.textContent = old; }, 1600);
      }
    }).catch(() => {});
  }
}

// solitude.js - BLOCK 6 / 9: PEERJS-NETZWERK (HOST, CLIENT-AUSSTIEG & BEITRITT)
"use strict";

function updateRoomHeaderBadge(roomNumber) {
  const badge = document.getElementById("headerRoomBadge");
  if (!badge) return;
  if (roomNumber) {
    badge.textContent = "Raum: " + roomNumber;
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

const Network = {
  peer: null,
  role: "local",
  roomNumber: null,
  myPeerId: null,
  connections: new Array(),
  hostConn: null,

  isHostOrLocal() {
    return this.role === "local" || this.role === "host";
  },

  hostRoom() {
    if (typeof Peer === "undefined") {
      alert("PeerJS konnte nicht geladen werden.");
      return;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
    }

    const fourDigits = String(Math.floor(1000 + Math.random() * 9000));
    const fullPeerId = "solitude-" + fourDigits;
    this.roomNumber = fourDigits;
    this.peer = new Peer(fullPeerId);
    this.role = "host";
    this.connections = new Array();

    const status = document.getElementById("roomStatusText");
    if (status) status.textContent = "Öffne Raum " + fourDigits + "...";

    this.peer.on("open", (id) => {
      this.myPeerId = id;
      updateRoomHeaderBadge(fourDigits);
      if (status) status.textContent = "Raum-PIN: " + fourDigits + " (offen für Mitspieler)";

      if (!LobbySlots.some((s) => s.type === "human-remote")) {
        const cand = LobbySlots.find((s) => s.slot >= 1);
        if (cand) {
          cand.type = "human-remote";
          cand.name = "Online-Platz";
          renderLobbySlots();
        }
      }
    });

    this.peer.on("error", (err) => {
      if (status) status.textContent = "Verbindungsfehler: " + err.type;
    });

    this.peer.on("connection", (conn) => {
      this.connections.push(conn);
      conn.on("data", (msg) => this.handleHostMessage(conn, msg));
      conn.on("close", () => this.handlePeerDisconnect(conn.peer));
    });
  },

  handlePeerDisconnect(peerId) {
    this.connections = this.connections.filter((c) => c.peer !== peerId);
    const lobbySlot = LobbySlots.find((s) => s.peerId === peerId);
    if (lobbySlot) {
      lobbySlot.peerId = null;
      lobbySlot.name = "Online-Platz";
      renderLobbySlots();
    }

    const activeSlot = GameState.players.find((p) => p.peerId === peerId && p.type === "human-remote");
    if (activeSlot && GameState.winnerSlot === null) {
      const oldName = activeSlot.name;
      activeSlot.type = "bot";
      activeSlot.peerId = null;
      activeSlot.name = "Bot (" + oldName + ")";
      addLog(activeSlot.color, GAME_TEXTS.playerLeftBot(oldName));
      renderPlayersBar();
      if (GameState.currentTurn === activeSlot.slot && typeof SolitudeBot !== "undefined") {
        TurnTimer.stop();
        SolitudeBot.playFullTurn(GameState, activeSlot, handleCellAction);
      }
      this.broadcastState();
    }
  },

  joinRoom(code, playerName) {
    if (typeof Peer === "undefined") {
      alert("PeerJS konnte nicht geladen werden.");
      return;
    }
    const cleanDigits = String(code).replace(/\D/g, "").slice(0, 4);
    const status = document.getElementById("roomStatusText");
    if (cleanDigits.length !== 4) {
      if (status) status.textContent = "Bitte genau 4 Ziffern eingeben!";
      return;
    }

    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
    }

    this.roomNumber = cleanDigits;
    this.peer = new Peer();
    this.role = "client";
    setClientLobbyLocked(true);
    if (status) status.textContent = "Verbinde mit PIN " + cleanDigits + "...";

    this.peer.on("error", (err) => {
      if (status) status.textContent = "Raum " + cleanDigits + " nicht gefunden (" + err.type + ")";
      setClientLobbyLocked(false);
      this.role = "local";
    });

    this.peer.on("open", (id) => {
      this.myPeerId = id;
      this.connectToHostRoom(cleanDigits, (playerName || "").trim());
    });
  },

// solitude.js - BLOCK 7 / 9: HOST-MIGRATION & SYNCHRONISATION
  connectToHostRoom(cleanDigits, playerName) {
    const status = document.getElementById("roomStatusText");
    this.hostConn = this.peer.connect("solitude-" + cleanDigits, { reliable: true });

    this.hostConn.on("open", () => {
      updateRoomHeaderBadge(cleanDigits);
      this.startHeartbeat();
      if (status) status.textContent = "Verbunden mit PIN " + cleanDigits + " – warte auf Platz...";
      this.hostConn.send({
        type: "JOIN_REQUEST",
        peerId: this.myPeerId,
        name: playerName || ""
      });
    });

    this.hostConn.on("data", (msg) => {
      this.lastHostSeen = Date.now();
      if (msg.type === "PING") {
        try { this.hostConn.send({ type: "PONG" }); } catch (_) {}
        return;
      }
      if (msg.type === "PONG") return;

      if (msg.type === "JOIN_ACCEPTED") {
        LobbySlots = msg.slots || LobbySlots;
        renderLobbySlots();
        if (status) status.textContent = "Dabei als " + msg.assignedName + " – warte auf Spielstart...";
      } else if (msg.type === "LOBBY_SYNC") {
        LobbySlots = msg.slots || LobbySlots;
        renderLobbySlots();
      } else if (msg.type === "JOIN_FULL") {
        if (status) status.textContent = "Raum " + cleanDigits + " ist voll!";
        setClientLobbyLocked(false);
        this.role = "local";
      } else if (msg.type === "PLAY_SOUND") {
        SoundManager.play(msg.sound, true);
      } else if (msg.type === "STATE_SYNC") {
        Object.assign(GameState, msg.state);
        document.getElementById("lobbyModal").classList.add("hidden");
        renderPlayersBar();
        renderLogs();
        syncBoardFrame();
        const activePlayer = GameState.players.at(GameState.currentTurn);
        if (GameState.useTimer && activePlayer && !activePlayer.eliminated && GameState.winnerSlot === null) {
          TurnTimer.start(activePlayer);
        } else {
          TurnTimer.stop();
          TurnTimer.updateUI();
        }
      }
    });

    this.hostConn.on("close", () => this.handleHostDisconnect());
    this.hostConn.on("error", () => this.handleHostDisconnect());
  },

  promoteToHostWithRetry(roomDigits, mySavedName, attempt = 0) {
    const status = document.getElementById("roomStatusText");
    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
    }

    const newPeer = new Peer("solitude-" + roomDigits);
    this.peer = newPeer;
    this.role = "host";
    this.connections = new Array();
    this.hostConn = null;
    this.lastSeenMap.clear();

    newPeer.on("error", (err) => {
      if (err && err.type === "unavailable-id" && attempt < 6) {
        setTimeout(() => this.promoteToHostWithRetry(roomDigits, mySavedName, attempt + 1), 1500);
      } else if (status) {
        status.textContent = "Host-Übernahme Fehler: " + (err ? err.type : "unbekannt");
      }
    });

    newPeer.on("open", (id) => {
      this.myPeerId = id;
      setClientLobbyLocked(false);
      updateRoomHeaderBadge(roomDigits);
      this.startHeartbeat();
      if (status) status.textContent = "Raum-PIN: " + roomDigits + " (als Host übernommen)";

      const hostSlots = GameState.players.filter((p) => p.type === "human-local");
      hostSlots.forEach((hs) => {
        const oldName = hs.name;
        hs.type = "bot";
        hs.peerId = null;
        hs.name = "Bot (" + oldName + ")";
        addLog(hs.color, GAME_TEXTS.playerLeftBot(oldName));
      });

      const mySlot = GameState.players.find((p) => p.type === "human-remote" && p.peerId === this.oldClientPeerId);
      if (mySlot) {
        mySlot.type = "human-local";
        mySlot.peerId = null;
        mySlot.name = mySavedName;
      }

      GameState.players.forEach((p) => {
        if (p.type === "human-remote") {
          p.peerId = null;
        }
      });

      renderPlayersBar();
      syncBoardFrame();

      const activeSlot = GameState.players.at(GameState.currentTurn);
      if (activeSlot && !activeSlot.eliminated && GameState.winnerSlot === null) {
        TurnTimer.stop();
        if (activeSlot.type === "bot" && typeof SolitudeBot !== "undefined") {
          SolitudeBot.playFullTurn(GameState, activeSlot, handleCellAction);
        } else {
          TurnTimer.start(activeSlot);
        }
      }
      this.broadcastState();
    });

    newPeer.on("connection", (conn) => {
      this.connections.push(conn);
      this.lastSeenMap.set(conn.peer, Date.now());
      conn.on("data", (msg) => {
        this.lastSeenMap.set(conn.peer, Date.now());
        this.handleHostMessage(conn, msg);
      });
      conn.on("close", () => this.handlePeerDisconnect(conn.peer));
      conn.on("error", () => this.handlePeerDisconnect(conn.peer));
    });
  },
  handleHostDisconnect() {
    if (this.role !== "client" || !this.roomNumber) return;
    this.stopHeartbeat();
    const status = document.getElementById("roomStatusText");

    if (!GameState.players || GameState.players.length === 0 || GameState.currentTurn < 0) {
      if (status) status.textContent = "Verbindung zum Host getrennt.";
      setClientLobbyLocked(false);
      this.role = "local";
      return;
    }

    const remotePlayers = GameState.players.filter((p) => p.type === "human-remote" && p.peerId);
    const firstRemote = remotePlayers.at(0);
    const roomDigits = this.roomNumber;

    if (firstRemote && firstRemote.peerId === this.myPeerId) {
      this.oldClientPeerId = this.myPeerId;
      this.promoteToHostWithRetry(roomDigits, firstRemote.name, 0);
    } else {
      const me = GameState.players.find((p) => p.peerId === this.myPeerId);
      const myName = me ? me.name : "";
      setTimeout(() => {
        if (this.role === "client") {
          this.connectToHostRoom(roomDigits, myName);
        }
      }, 2000);
    }
  },

  handleHostMessage(conn, msg) {
    if (msg.type === "PING") {
      try { conn.send({ type: "PONG" }); } catch (_) {}
      return;
    }
    if (msg.type === "PONG") return;

    if (msg.type === "JOIN_REQUEST") {
      let openSlot = GameState.players.find((s) => s.type === "human-remote" && !s.peerId && GameState.currentTurn >= 0);
      if (openSlot) {
        openSlot.peerId = msg.peerId;
        if (msg.name) openSlot.name = msg.name;
        renderPlayersBar();
        this.broadcastState();
        return;
      }

      openSlot = LobbySlots.find((s) => s.type === "human-remote" && !s.peerId);
      if (!openSlot) {
        openSlot = LobbySlots.find((s) => s.slot >= 1 && s.type === "bot");
        if (openSlot) openSlot.type = "human-remote";
      }
      if (openSlot) {
        openSlot.peerId = msg.peerId;
        openSlot.name = msg.name || ("Spieler " + (openSlot.slot + 1));
        renderLobbySlots();
        conn.send({
          type: "JOIN_ACCEPTED",
          assignedName: openSlot.name,
          slots: LobbySlots
        });
        this.broadcastLobby();
      } else {
        conn.send({ type: "JOIN_FULL" });
      }
    } else if (msg.type === "CLIENT_CLICK") {
      const activePlayer = GameState.players.at(GameState.currentTurn);
      if (activePlayer && activePlayer.peerId === conn.peer) {
        handleCellAction(msg.r, msg.c);
      }
    }
  },

  sendToHost(payload) {
    if (this.hostConn && this.hostConn.open) this.hostConn.send(payload);
  },

  broadcastSound(eventName) {
    if (this.role !== "host") return;
    this.connections.forEach((c) => {
      if (c.open) c.send({ type: "PLAY_SOUND", sound: eventName });
    });
  },

  broadcastLobby() {
    if (this.role !== "host") return;
    this.connections.forEach((c) => {
      if (c.open) c.send({ type: "LOBBY_SYNC", slots: LobbySlots });
    });
  },

  broadcastState() {
    if (this.role !== "host") return;
    const snapshot = {
      cols: GameState.cols,
      rows: GameState.rows,
      presetName: GameState.presetName,
      fixedStarts: GameState.fixedStarts,
      useTimer: GameState.useTimer,
      timerSec: GameState.timerSec,
      cells: GameState.cells,
      players: GameState.players,
      currentTurn: GameState.currentTurn,
      phase: GameState.phase,
      turnCounter: GameState.turnCounter,
      pendingMove: GameState.pendingMove,
      validMoves: GameState.validMoves,
      validRemovals: GameState.validRemovals,
      logs: GameState.logs,
      winnerSlot: GameState.winnerSlot
    };
    this.connections.forEach((c) => {
      if (c.open) c.send({ type: "STATE_SYNC", state: snapshot });
    });
  }
};



// solitude.js - BLOCK 8 / 9: STARTMENÜ-SLOTS, SPERRE & F12-VERSIONSPRÜFUNG
"use strict";

let SelectedPlayerCount = 2;
let LobbySlots = new Array();

function createDefaultSolitudeSlots(count) {
  const list = new Array();
  for (let i = 0; i < count; i++) {
    const colorObj = PLAYER_PALETTE.at(i);
    const isBot = (count === 2) ? false : (i >= 2);
    list.push({
      slot: i,
      color: colorObj,
      name: isBot ? ("Bot " + (i + 1)) : ("Spieler " + (i + 1)),
      type: isBot ? "bot" : "human-local",
      peerId: null
    });
  }
  return list;
}

function updateBoardPresetLabelsForCount(count) {
  const entry = getMatrixEntry(count);
  const stdLabel = document.getElementById("presetStandardLabel");
  const blitzLabel = document.getElementById("presetBlitzLabel");
  const colsInput = document.getElementById("customColsInput");
  const rowsInput = document.getElementById("customRowsInput");

  if (stdLabel) {
    stdLabel.textContent = entry.standard.cols + " \u{00D7} " + entry.standard.rows + " Felder (Standard)";
  }
  if (blitzLabel) {
    blitzLabel.textContent = entry.blitz.cols + " \u{00D7} " + entry.blitz.rows + " Felder (Blitz)";
  }

  const checkedPreset = document.querySelector('input[name="boardPreset"]:checked');
  const selectedPreset = checkedPreset ? checkedPreset.value : "standard";
  if (colsInput && rowsInput && selectedPreset !== "custom") {
    const target = selectedPreset === "blitz" ? entry.blitz : entry.standard;
    colsInput.value = target.cols;
    rowsInput.value = target.rows;
  }
}

function renderLobbySlots() {
  const list = document.getElementById("slotList");
  if (!list) return;
  list.innerHTML = "";

  LobbySlots.forEach((slotObj, idx) => {
    const row = document.createElement("div");
    row.className = "slot-item";

    const dot = document.createElement("span");
    dot.className = "player-dot";
    dot.style.background = slotObj.color.color;

    const colorLabel = document.createElement("strong");
    colorLabel.textContent = slotObj.color.name;
    colorLabel.style.color = slotObj.color.textColor || slotObj.color.color;

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.maxLength = 18;
    nameInput.value = slotObj.name;
    nameInput.addEventListener("input", (e) => {
      LobbySlots.at(idx).name = e.target.value.trim() || ("Spieler " + (idx + 1));
      Network.broadcastLobby();
    });

    const typeSelect = document.createElement("select");
    const opts = new Array(
      new Array("human-local", "Lokal"),
      new Array("human-remote", "Online-Platz"),
      new Array("bot", "Bot (KI)")
    );
    opts.forEach((pair) => {
      const opt = document.createElement("option");
      opt.value = pair.at(0);
      opt.textContent = pair.at(1);
      if (slotObj.type === pair.at(0)) opt.selected = true;
      typeSelect.appendChild(opt);
    });
    typeSelect.addEventListener("change", (e) => {
      LobbySlots.at(idx).type = e.target.value;
      if (e.target.value === "bot" && LobbySlots.at(idx).name.startsWith("Spieler ")) {
        LobbySlots.at(idx).name = "Bot " + (idx + 1);
      } else if (e.target.value === "human-local" && LobbySlots.at(idx).name.startsWith("Bot ")) {
        LobbySlots.at(idx).name = "Spieler " + (idx + 1);
      }
      renderLobbySlots();
      Network.broadcastLobby();
    });

    row.append(dot, colorLabel, nameInput, typeSelect);
    list.appendChild(row);
  });

  if (Network.role === "client") setClientLobbyLocked(true);
}

function setClientLobbyLocked(locked) {
  const startBtn = document.getElementById("startGameBtn");
  const hostBtn = document.getElementById("hostOnlineBtn");
  if (startBtn) startBtn.disabled = Boolean(locked);
  if (hostBtn) hostBtn.disabled = Boolean(locked);
  document.querySelectorAll("#lobbyModal input, #lobbyModal select").forEach((el) => {
    if (el.id === "joinCodeInput" || el.id === "joinNameInput") return;
    el.disabled = Boolean(locked);
  });
}

function formatShortBuildDate(dateObj) {
  if (!dateObj || Number.isNaN(dateObj.getTime())) return "";
  const datePart = dateObj.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
  const timePart = dateObj.toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit"
  });
  return "Version: " + datePart + " \u{00B7} " + timePart;
}

function formatFileDate(rawHeader) {
  if (!rawHeader) return null;
  const d = new Date(rawHeader);
  if (Number.isNaN(d.getTime())) return String(rawHeader);
  return d.toLocaleString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}

async function inspectRealFile(fileName) {
  const isLocalFile = window.location.protocol === "file:";
  const url = isLocalFile ? fileName : (fileName + "?chk=" + Date.now());
  const res = await fetch(url, { cache: "no-store" });
  const lastModRaw = res.headers.get("Last-Modified");
  const buf = await res.arrayBuffer();
  let hashHex = "";
  if (window.crypto && window.crypto.subtle) {
    const digest = await window.crypto.subtle.digest("SHA-256", buf);
    hashHex = Array.from(new Uint8Array(digest))
      .slice(0, 4)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return {
    bytes: buf.byteLength,
    hash: hashHex,
    lastModRaw,
    lastModDate: lastModRaw ? new Date(lastModRaw) : null
  };
}

async function logVersionAndFileDates() {
  const buildEl = document.getElementById("headerBuildTime");
  const lobbyVerEl = document.getElementById("lobbyVersionTag");
  const isLocalFile = window.location.protocol === "file:";

  if (document.fonts && document.fonts.load) {
    try {
      const faces = await document.fonts.load('24px "LudoFont"', "\u{265F}");
      console.log("[SOLITUDE] LudoFont Status: " + (faces.length > 0 ? "GELADEN (" + faces.at(0).status + ")" : "NICHT GELADEN"));
    } catch (err) {
      console.log("[SOLITUDE] LudoFont Fehler: " + err);
    }
  }

  const files = new Array("solitude.html", "solitude.js", "ludofont.ttf", "solitude-board.js", "solitude-bot.js");
  let latestDate = null;

  for (const fileName of files) {
    try {
      const info = await inspectRealFile(fileName);
      if (info.lastModDate && !Number.isNaN(info.lastModDate.getTime())) {
        if (!latestDate || info.lastModDate > latestDate) {
          latestDate = info.lastModDate;
        }
      }
      const dateStr = formatFileDate(info.lastModRaw) || (fileName === "solitude.html" ? formatFileDate(document.lastModified) : "kein Header");
      console.log("[SOLITUDE] " + fileName + " -> " + info.bytes + " Bytes | SHA256: " + info.hash + " | Stand: " + dateStr);
    } catch (err) {
      console.log("[SOLITUDE] " + fileName + " -> nicht lesbar (" + err + ")");
    }
  }

  if (latestDate) {
    const versionText = formatShortBuildDate(latestDate);
    if (buildEl) buildEl.textContent = versionText;
    if (lobbyVerEl) lobbyVerEl.textContent = versionText;
  } else if (isLocalFile) {
    const localDate = new Date(document.lastModified);
    const labelText = formatShortBuildDate(localDate) + " (lokal)";
    if (buildEl) buildEl.textContent = labelText;
    if (lobbyVerEl) lobbyVerEl.textContent = labelText;
  }
}


// solitude.js - BLOCK 9 / 9: EVENT-LISTENER & APP-START
"use strict";

function initSolitudeApp() {
  const brandIcon = document.getElementById("brandIcon");
  if (brandIcon) brandIcon.textContent = "\u{265F}";

  SoundManager.init();
  LobbySlots = createDefaultSolitudeSlots(SelectedPlayerCount);
  updateBoardPresetLabelsForCount(SelectedPlayerCount);
  renderLobbySlots();
  logVersionAndFileDates();

  document.querySelectorAll('input[name="playerCount"]').forEach((radio) => {
    radio.addEventListener("change", (e) => {
      if (Network.role === "client") return;
      SelectedPlayerCount = parseInt(e.target.value, 10) || 2;
      LobbySlots = createDefaultSolitudeSlots(SelectedPlayerCount);
      updateBoardPresetLabelsForCount(SelectedPlayerCount);
      renderLobbySlots();
      Network.broadcastLobby();
    });
  });

  document.querySelectorAll('input[name="boardPreset"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      updateBoardPresetLabelsForCount(SelectedPlayerCount);
    });
  });

  document.getElementById("soundToggleBtn").addEventListener("click", () => SoundManager.toggle());
  document.getElementById("copyLogBtn").addEventListener("click", (e) => copyProtocolToClipboard(e));

  document.getElementById("logHeader").addEventListener("click", () => {
    document.getElementById("logPanel").classList.toggle("open");
    renderLogs();
  });

  document.getElementById("openLobbyBtn").addEventListener("click", () => {
    document.getElementById("lobbyModal").classList.remove("hidden");
  });

  document.getElementById("closeLobbyBtn").addEventListener("click", () => {
    document.getElementById("lobbyModal").classList.add("hidden");
  });

  document.getElementById("openStatsBtn").addEventListener("click", () => {
    const frame = document.getElementById("statsFrame");
    if (frame) frame.src = "solitude-statistic.html?t=" + Date.now();
    document.getElementById("statsModal").classList.remove("hidden");
  });

  document.getElementById("closeStatsBtn").addEventListener("click", () => {
    document.getElementById("statsModal").classList.add("hidden");
  });

  document.getElementById("hostOnlineBtn").addEventListener("click", () => Network.hostRoom());
  document.getElementById("joinOnlineBtn").addEventListener("click", () => {
    const code = document.getElementById("joinCodeInput").value;
    const name = document.getElementById("joinNameInput").value;
    Network.joinRoom(code, name);
  });

  document.getElementById("startGameBtn").addEventListener("click", () => {
    if (Network.role === "client") return;

    const checkedPreset = document.querySelector('input[name="boardPreset"]:checked');
    const preset = checkedPreset ? checkedPreset.value : "standard";
    const matrixEntry = getMatrixEntry(SelectedPlayerCount);
    let cols = matrixEntry.standard.cols;
    let rows = matrixEntry.standard.rows;
    let starts = matrixEntry.standard.starts;

    if (preset === "blitz") {
      cols = matrixEntry.blitz.cols;
      rows = matrixEntry.blitz.rows;
      starts = matrixEntry.blitz.starts;
    } else if (preset === "custom") {
      cols = Math.max(4, Math.min(15, parseInt(document.getElementById("customColsInput").value, 10) || 8));
      rows = Math.max(4, Math.min(15, parseInt(document.getElementById("customRowsInput").value, 10) || 6));
      starts = computeCustomStarts(SelectedPlayerCount, cols, rows);
    }

    const fixedStarts = document.getElementById("fixedStartsCheck").checked;
    const useTimer = document.getElementById("useTimerCheck").checked;
    const timerSec = Math.max(5, Math.min(300, parseInt(document.getElementById("timerSecondsInput").value, 10) || 30));
    const checkedStart = document.querySelector('input[name="startPlayerMode"]:checked');
    const startPlayerMode = checkedStart ? checkedStart.value : "random";

    document.getElementById("lobbyModal").classList.add("hidden");
    startNewMatch({
      cols,
      rows,
      presetName: preset,
      starts,
      fixedStarts,
      useTimer,
      timerSec,
      startPlayerMode,
      slots: LobbySlots
    });
  });
}

if (document.readyState !== "loading") {
  initSolitudeApp();
} else {
  window.addEventListener("DOMContentLoaded", initSolitudeApp);
}
