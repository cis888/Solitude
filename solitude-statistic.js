// solitude-statistic.js - Auswertung, Rangliste & CSV-Export für Solitude
"use strict";

const STATS_STORAGE_KEY = "solitude_match_history_v1";

function loadMatchHistory() {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : new Array();
    return Array.isArray(parsed) ? parsed : new Array();
  } catch (_) {
    return new Array();
  }
}

function buildPlayerRanking(matches) {
  const statsMap = new Map();

  const ensurePlayer = (name) => {
    const clean = (name || "").trim();
    if (!clean) return null;
    if (!statsMap.has(clean)) {
      statsMap.set(clean, {
        name: clean,
        games: 0,
        wins: 0,
        isolations: 0,
        winMovesSum: 0
      });
    }
    return statsMap.get(clean);
  };

  matches.forEach((m) => {
    const participants = Array.isArray(m.spielerListe) ? m.spielerListe : new Array();
    participants.forEach((pName) => {
      const rec = ensurePlayer(pName);
      if (rec) rec.games += 1;
    });

    if (m.gewinner) {
      const winRec = ensurePlayer(m.gewinner);
      if (winRec) {
        winRec.wins += 1;
        winRec.winMovesSum += Number(m.zuegeGewinner) || 0;
      }
    }

    if (m.isolierungen && typeof m.isolierungen === "object") {
      Object.entries(m.isolierungen).forEach((pair) => {
        const rec = ensurePlayer(pair.at(0));
        if (rec) rec.isolations += Number(pair.at(1)) || 0;
      });
    }
  });

  const list = Array.from(statsMap.values());
  list.sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    const rateA = a.games > 0 ? a.wins / a.games : 0;
    const rateB = b.games > 0 ? b.wins / b.games : 0;
    if (Math.abs(rateB - rateA) > 0.0001) return rateB - rateA;
    if (b.isolations !== a.isolations) return b.isolations - a.isolations;
    return a.name.localeCompare(b.name, "de");
  });

  return list;
}

function renderStatistics() {
  const matches = loadMatchHistory();
  const ranking = buildPlayerRanking(matches);

  const rankingBody = document.getElementById("rankingBody");
  const rankingEmpty = document.getElementById("rankingEmpty");
  const historyBody = document.getElementById("historyBody");
  const historyEmpty = document.getElementById("historyEmpty");

  rankingBody.innerHTML = "";
  if (ranking.length === 0) {
    rankingEmpty.classList.remove("hidden");
  } else {
    rankingEmpty.classList.add("hidden");
    ranking.forEach((row, idx) => {
      const tr = document.createElement("tr");
      const rate = row.games > 0 ? Math.round((row.wins / row.games) * 100) + " %" : "0 %";
      const avgWinMoves = row.wins > 0 ? (row.winMovesSum / row.wins).toFixed(1) : "–";

      const cells = new Array(
        { text: String(idx + 1) + ".", cls: idx === 0 ? "rank-1" : "" },
        { text: row.name, cls: idx === 0 ? "rank-1" : "" },
        { text: String(row.games), cls: "num" },
        { text: String(row.wins), cls: "num" },
        { text: rate, cls: "num" },
        { text: String(row.isolations), cls: "num" },
        { text: avgWinMoves, cls: "num" }
      );

      cells.forEach((c) => {
        const td = document.createElement("td");
        td.textContent = c.text;
        if (c.cls) td.className = c.cls;
        tr.appendChild(td);
      });

      rankingBody.appendChild(tr);
    });
  }

  historyBody.innerHTML = "";
  if (matches.length === 0) {
    historyEmpty.classList.remove("hidden");
  } else {
    historyEmpty.classList.add("hidden");
    matches.slice().reverse().forEach((m) => {
      const tr = document.createElement("tr");
      const cells = new Array(
        { text: String(m.nr || ""), cls: "num" },
        { text: m.partie || "", cls: "" },
        { text: m.modus || "", cls: "" },
        { text: m.brett || "", cls: "" },
        { text: m.spielerString || "", cls: "" },
        { text: m.gewinner || "", cls: "winner-cell" },
        { text: String(m.zuegeGewinner ?? ""), cls: "num" },
        { text: String(m.zuegeGesamt ?? ""), cls: "num" }
      );

      cells.forEach((c) => {
        const td = document.createElement("td");
        td.textContent = c.text;
        if (c.cls) td.className = c.cls;
        tr.appendChild(td);
      });

      historyBody.appendChild(tr);
    });
  }
}

function escapeCsvField(val) {
  const str = String(val ?? "");
  if (str.includes(";") || str.includes('"') || str.includes("\n")) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function exportMatchesCsv() {
  const matches = loadMatchHistory();
  if (matches.length === 0) {
    alert("Keine Partien zum Exportieren vorhanden.");
    return;
  }

  const header = new Array("Nr", "Datum", "Modus", "Brett", "Mitspieler", "Gewinner", "SiegZuege", "ZuegeGesamt").join(";");
  const rows = matches.map((m) => {
    return new Array(
      escapeCsvField(m.nr),
      escapeCsvField(m.partie),
      escapeCsvField(m.modus),
      escapeCsvField(m.brett),
      escapeCsvField(m.spielerString),
      escapeCsvField(m.gewinner),
      escapeCsvField(m.zuegeGewinner),
      escapeCsvField(m.zuegeGesamt)
    ).join(";");
  });

  const csvContent = "\uFEFF" + header + "\n" + rows.join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = "solitude-statistik.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function clearMatchHistory() {
  if (!confirm("Möchtest du wirklich alle gespeicherten Solitude-Statistiken unwiderruflich löschen?")) return;
  localStorage.removeItem(STATS_STORAGE_KEY);
  renderStatistics();
}

function initStatisticPage() {
  document.getElementById("refreshStatsBtn").addEventListener("click", renderStatistics);
  document.getElementById("exportCsvBtn").addEventListener("click", exportMatchesCsv);
  document.getElementById("clearStatsBtn").addEventListener("click", clearMatchHistory);
  renderStatistics();
}

if (document.readyState !== "loading") {
  initStatisticPage();
} else {
  window.addEventListener("DOMContentLoaded", initStatisticPage);
}
