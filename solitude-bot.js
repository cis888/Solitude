// solitude-bot.js - Basis-KI-Controller für Solitude (Zug- & Entfernungs-Strategie)
"use strict";

const SolitudeBot = {
  moveTimerId: null,
  removeTimerId: null,

  clearTimers() {
    if (this.moveTimerId !== null) {
      clearTimeout(this.moveTimerId);
      this.moveTimerId = null;
    }
    if (this.removeTimerId !== null) {
      clearTimeout(this.removeTimerId);
      this.removeTimerId = null;
    }
  },

  countFreeNeighbors(state, r, c, ignoreSlot, extraBlockedKey = null) {
    let count = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= state.rows || nc < 0 || nc >= state.cols) continue;
        if (state.cells.at(nr).at(nc).removed) continue;
        if (extraBlockedKey && (nr + "," + nc) === extraBlockedKey) continue;
        const occ = state.players.some(
          (p) => p.type !== "empty" && p.slot !== ignoreSlot && p.r === nr && p.c === nc
        );
        if (!occ) count += 1;
      }
    }
    return count;
  },

  chooseBestMove(state, botPlayer) {
    const moves = state.validMoves || new Array();
    if (moves.length === 0) return null;

    let bestMove = moves.at(0);
    let bestScore = -Infinity;

    moves.forEach((m) => {
      const mobility = this.countFreeNeighbors(state, m.r, m.c, botPlayer.slot);
      const centerDist = Math.abs(m.r - (state.rows - 1) / 2) + Math.abs(m.c - (state.cols - 1) / 2);
      const score = mobility * 10 - centerDist + Math.random() * 0.5;
      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
      }
    });

    return bestMove;
  },

  chooseBestRemoval(state, botPlayer) {
    const removals = state.validRemovals || new Array();
    if (removals.length === 0) return null;

    const opponents = state.players.filter(
      (p) => p.type !== "empty" && !p.eliminated && p.slot !== botPlayer.slot
    );

    let bestRem = removals.at(0);
    let bestScore = -Infinity;

    removals.forEach((rem) => {
      let score = 0;
      const key = rem.r + "," + rem.c;

      opponents.forEach((opp) => {
        const distR = Math.abs(opp.r - rem.r);
        const distC = Math.abs(opp.c - rem.c);
        if (distR <= 1 && distC <= 1) {
          const oppAfter = this.countFreeNeighbors(state, opp.r, opp.c, -1, key);
          score += 25;
          if (oppAfter === 0) score += 200;
          else if (oppAfter === 1) score += 60;
        }
      });

      const ownDistR = Math.abs(botPlayer.r - rem.r);
      const ownDistC = Math.abs(botPlayer.c - rem.c);
      if (ownDistR <= 1 && ownDistC <= 1) {
        score -= 12;
      }

      score += Math.random() * 0.5;
      if (score > bestScore) {
        bestScore = score;
        bestRem = rem;
      }
    });

    return bestRem;
  },

  playFullTurn(state, botPlayer, actionCallback) {
    this.clearTimers();

    if (state.phase === "move") {
      this.moveTimerId = setTimeout(() => {
        this.moveTimerId = null;
        if (state.currentTurn !== botPlayer.slot || state.phase !== "move") return;
        const move = this.chooseBestMove(state, botPlayer);
        if (!move) return;
        actionCallback(move.r, move.c);

        this.removeTimerId = setTimeout(() => {
          this.removeTimerId = null;
          if (state.currentTurn !== botPlayer.slot || state.phase !== "remove") return;
          const rem = this.chooseBestRemoval(state, botPlayer);
          if (rem) actionCallback(rem.r, rem.c);
        }, 420);
      }, 420);
    } else if (state.phase === "remove") {
      this.removeTimerId = setTimeout(() => {
        this.removeTimerId = null;
        if (state.currentTurn !== botPlayer.slot || state.phase !== "remove") return;
        const rem = this.chooseBestRemoval(state, botPlayer);
        if (rem) actionCallback(rem.r, rem.c);
      }, 420);
    }
  }
};
