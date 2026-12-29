// solitude-board.js - Direkter SVG-Brett-Renderer (1:1 LudoFont-Glyphe wie in ludo3468.js)
"use strict";

const SVG_NS = "http://www.w3.org/2000/svg";
const GLYPH_PAWN = "\u{265F}\u{FE0E}";
const GLYPH_SKULL = "\u{1F480}\u{FE0E}";

const BoardViewState = {
  cols: 8,
  rows: 6,
  cells: new Array(),
  players: new Array(),
  currentTurn: -1,
  phase: "idle",
  validMoves: new Array(),
  validRemovals: new Array(),
  fixedStarts: true,
  interactive: false
};

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const pair of Object.entries(attrs)) {
    el.setAttribute(pair.at(0), pair.at(1));
  }
  return el;
}

function renderSolitudeBoard(payload) {
  if (payload) {
    Object.assign(BoardViewState, payload);
  }
  const svg = document.getElementById("boardSvg");
  if (!svg) return;
  svg.innerHTML = "";

  const cols = BoardViewState.cols;
  const rows = BoardViewState.rows;
  if (!cols || !rows || BoardViewState.cells.length === 0) return;

  const marginLeft = 48;
  const marginTop = 24;
  const marginRight = 24;
  const marginBottom = 46;
  const gap = 8;

  const maxCellW = (1000 - marginLeft - marginRight - (cols - 1) * gap) / cols;
  const maxCellH = (1000 - marginTop - marginBottom - (rows - 1) * gap) / rows;
  const cellSize = Math.floor(Math.min(maxCellW, maxCellH, 125));

  const gridW = cols * cellSize + (cols - 1) * gap;
  const gridH = rows * cellSize + (rows - 1) * gap;
  const startX = Math.round((1000 - gridW + marginLeft - marginRight) / 2);
  const startY = Math.round((1000 - gridH + marginTop - marginBottom) / 2);

  const pad = 16;
  svg.appendChild(svgEl("rect", {
    x: startX - pad,
    y: startY - pad,
    width: gridW + pad * 2,
    height: gridH + pad * 2,
    rx: 18,
    fill: "#111827",
    stroke: "#facc15",
    "stroke-width": 4
  }));

  const labelFontSize = Math.max(18, Math.min(28, Math.round(cellSize * 0.34)));
  for (let c = 0; c < cols; c++) {
    const cx = startX + c * (cellSize + gap) + cellSize / 2;
    const txt = svgEl("text", {
      x: cx,
      y: startY + gridH + pad + 18,
      fill: "#93c5fd",
      "font-size": labelFontSize,
      "font-weight": "700",
      "text-anchor": "middle",
      "dominant-baseline": "central"
    });
    txt.textContent = String.fromCharCode(65 + c);
    svg.appendChild(txt);
  }

  for (let r = 0; r < rows; r++) {
    const cy = startY + r * (cellSize + gap) + cellSize / 2;
    const txt = svgEl("text", {
      x: startX - pad - 18,
      y: cy,
      fill: "#93c5fd",
      "font-size": labelFontSize,
      "font-weight": "700",
      "text-anchor": "middle",
      "dominant-baseline": "central"
    });
    txt.textContent = String(rows - r);
    svg.appendChild(txt);
  }

  const activePlayer = BoardViewState.players.at(BoardViewState.currentTurn);
  const activeColor = activePlayer ? activePlayer.color.color : "MediumSeaGreen";

  const moveSet = new Set(BoardViewState.validMoves.map((m) => m.r + "," + m.c));
  const removeSet = new Set(BoardViewState.validRemovals.map((m) => m.r + "," + m.c));

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = BoardViewState.cells.at(r).at(c);
      const x = startX + c * (cellSize + gap);
      const y = startY + r * (cellSize + gap);
      const key = r + "," + c;

      const isMoveTarget = BoardViewState.interactive && BoardViewState.phase === "move" && moveSet.has(key);
      const isRemoveTarget = BoardViewState.interactive && BoardViewState.phase === "remove" && removeSet.has(key);
      const isClickable = isMoveTarget || isRemoveTarget;

      const group = svgEl("g", {
        class: isClickable ? "cell-clickable" : ""
      });

      if (cell.removed) {
        group.appendChild(svgEl("rect", {
          x,
          y,
          width: cellSize,
          height: cellSize,
          rx: 10,
          fill: "#070d19",
          stroke: "#1e293b",
          "stroke-width": 2
        }));

        const crossColor = cell.removedByColor || "red";
        const crossFont = Math.max(20, Math.round(cellSize * 0.46));
        const crossTxt = svgEl("text", {
          x: x + cellSize / 2,
          y: y + cellSize * 0.38,
          fill: crossColor,
          "font-size": crossFont,
          "font-weight": "900",
          class: "pawn-glyph"
        });
        crossTxt.textContent = "\u{2715}";
        group.appendChild(crossTxt);

        if (cell.removedTurn) {
          const turnFont = Math.max(12, Math.round(cellSize * 0.24));
          const numTxt = svgEl("text", {
            x: x + cellSize / 2,
            y: y + cellSize * 0.74,
            fill: "#cbd5e1",
            "font-size": turnFont,
            "font-weight": "700",
            "text-anchor": "middle",
            "dominant-baseline": "central"
          });
          numTxt.textContent = String(cell.removedTurn);
          group.appendChild(numTxt);
        }
      } else {
        const hasStartOwner = cell.startSlot !== null && cell.startSlot !== undefined;
        const isBlackStart = BoardViewState.fixedStarts && hasStartOwner;
        const startOwner = hasStartOwner ? BoardViewState.players.at(cell.startSlot) : null;
        const startDotColor = startOwner ? startOwner.color.color : "yellow";

        let fill = isBlackStart ? "black" : "gold";
        let stroke = isBlackStart ? "#334155" : "#ca8a04";
        let strokeW = isBlackStart ? 3 : 2.5;

        if (isMoveTarget) {
          fill = activeColor;
          stroke = "white";
          strokeW = 4;
        }

        group.appendChild(svgEl("rect", {
          x,
          y,
          width: cellSize,
          height: cellSize,
          rx: 10,
          fill,
          stroke,
          "stroke-width": strokeW,
          class: isMoveTarget ? "highlight-pulse" : ""
        }));

        if (isBlackStart) {
          const dotR = Math.max(6, Math.round(cellSize * 0.14));
          group.appendChild(svgEl("circle", {
            cx: x + cellSize / 2,
            cy: y + cellSize / 2,
            r: dotR,
            fill: startDotColor
          }));
        }

        if (isRemoveTarget) {
          const crossFont = Math.max(20, Math.round(cellSize * 0.46));
          const previewCross = svgEl("text", {
            x: x + cellSize / 2,
            y: y + cellSize / 2,
            fill: activeColor,
            stroke: "black",
            "stroke-width": 1.5,
            "font-size": crossFont,
            "font-weight": "900",
            class: "pawn-glyph highlight-pulse"
          });
          previewCross.textContent = "\u{2715}";
          group.appendChild(previewCross);
        }
      }

      if (isClickable && typeof handleCellAction === "function") {
        group.addEventListener("click", () => handleCellAction(r, c));
      }

      svg.appendChild(group);
    }
  }

  const r = cellSize * 0.44;
  const fontSize = Math.round(r * 1.95);
  const baseStrokeW = Math.max(2, r * 0.13);
  const glyphY = -r * 0.125;

  BoardViewState.players.forEach((player) => {
    if (!player || player.type === "empty" || player.r === null || player.c === null) return;
    const cx = startX + player.c * (cellSize + gap) + cellSize / 2;
    const cy = startY + player.r * (cellSize + gap) + cellSize / 2;
    const cell = BoardViewState.cells.at(player.r).at(player.c);
    const isColoredField = BoardViewState.fixedStarts && cell && cell.startSlot !== null;
    const symbol = player.eliminated ? GLYPH_SKULL : GLYPH_PAWN;

    const group = svgEl("g", {
      transform: "translate(" + cx + ", " + cy + ")"
    });

    if (isColoredField) {
      const isLightColor = player.color.color === "yellow" || player.color.color === "silver";
      const haloGlyph = svgEl("text", {
        x: 0,
        y: glyphY,
        "font-size": fontSize,
        fill: "none",
        stroke: isLightColor ? "black" : "white",
        "stroke-width": baseStrokeW * 2.35,
        "stroke-opacity": "0.92",
        class: "pawn-glyph"
      });
      haloGlyph.textContent = symbol;
      group.appendChild(haloGlyph);
    }

    const glyph = svgEl("text", {
      x: 0,
      y: glyphY,
      "font-size": fontSize,
      fill: player.color.color,
      stroke: player.color.stroke,
      "stroke-width": baseStrokeW,
      class: "pawn-glyph"
    });
    glyph.textContent = symbol;

    group.appendChild(glyph);
    svg.appendChild(group);
  });
}
