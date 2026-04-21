import { useCallback, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Cell {
  isBomb: boolean;
  neighborCount: number;
  isRevealed: boolean;
  isFlagged: boolean;
}

type GameStatus = "idle" | "playing" | "won" | "lost";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getNeighborIndices(idx: number, rows: number, cols: number): number[] {
  const r = Math.floor(idx / cols);
  const c = idx % cols;
  const neighbors: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        neighbors.push(nr * cols + nc);
      }
    }
  }
  return neighbors;
}

function generateBoard(rows: number, cols: number, bombCount: number): Cell[] {
  const total = rows * cols;
  const safeBombs = Math.min(bombCount, total - 1);

  const indices = Array.from({ length: total }, (_, i) => i);
  for (let i = total - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const bombSet = new Set(indices.slice(0, safeBombs));

  const cells: Cell[] = Array.from({ length: total }, (_, i) => ({
    isBomb: bombSet.has(i),
    neighborCount: 0,
    isRevealed: false,
    isFlagged: false,
  }));

  for (let i = 0; i < total; i++) {
    if (cells[i].isBomb) continue;
    cells[i].neighborCount = getNeighborIndices(i, rows, cols).filter(
      (n) => cells[n].isBomb,
    ).length;
  }

  return cells;
}

const NUMBER_COLORS: Record<number, string> = {
  1: "#1976D2",
  2: "#388E3C",
  3: "#D32F2F",
  4: "#7B1FA2",
  5: "#E64A19",
  6: "#0097A7",
  7: "#424242",
  8: "#757575",
};

// ─── Component ────────────────────────────────────────────────────────────────

export default function Minesweeper() {
  const [rowsInput, setRowsInput] = useState("9");
  const [colsInput, setColsInput] = useState("9");
  const [bombInput, setBombInput] = useState("10");

  const [rows, setRows] = useState(9);
  const [cols, setCols] = useState(9);
  const [board, setBoard] = useState<Cell[]>(() => generateBoard(9, 9, 10));
  const [status, setStatus] = useState<GameStatus>("idle");
  const [flagMode, setFlagMode] = useState(false);
  const [bombCount, setBombCount] = useState(10);

  const flagsPlaced = board.filter((c) => c.isFlagged).length;
  const remainingBombs = bombCount - flagsPlaced;

  const handleRegenerate = useCallback(() => {
    const r = Math.max(5, Math.min(15, parseInt(rowsInput, 10) || 9));
    const c = Math.max(5, Math.min(15, parseInt(colsInput, 10) || 9));
    const b = Math.max(1, Math.min(r * c - 1, parseInt(bombInput, 10) || 10));
    setRows(r);
    setCols(c);
    setBombCount(b);
    setBoard(generateBoard(r, c, b));
    setStatus("idle");
    setFlagMode(false);
  }, [rowsInput, colsInput, bombInput]);

  const floodReveal = useCallback(
    (startIdx: number, cells: Cell[]): Cell[] => {
      const next = [...cells];
      const queue = [startIdx];
      const visited = new Set<number>();
      while (queue.length > 0) {
        const idx = queue.shift()!;
        if (visited.has(idx)) continue;
        visited.add(idx);
        next[idx] = { ...next[idx], isRevealed: true, isFlagged: false };
        if (next[idx].neighborCount === 0) {
          getNeighborIndices(idx, rows, cols).forEach((n) => {
            if (!next[n].isRevealed && !next[n].isBomb) queue.push(n);
          });
        }
      }
      return next;
    },
    [rows, cols],
  );

  const handleCellPress = useCallback(
    (idx: number) => {
      if (status === "won" || status === "lost") return;

      const cell = board[idx];

      if (flagMode) {
        if (cell.isRevealed) return;
        const next = [...board];
        next[idx] = { ...cell, isFlagged: !cell.isFlagged };
        setBoard(next);
        return;
      }

      if (cell.isRevealed || cell.isFlagged) return;

      if (cell.isBomb) {
        const next = board.map((c) =>
          c.isBomb ? { ...c, isRevealed: true } : c,
        );
        next[idx] = { ...next[idx], isRevealed: true };
        setBoard(next);
        setStatus("lost");
        Alert.alert("💥 BOOM!", "You hit a mine. Game over!", [
          { text: "New Game", onPress: handleRegenerate },
        ]);
        return;
      }

      const startStatus: GameStatus = status === "idle" ? "playing" : status;

      let next: Cell[];
      if (cell.neighborCount === 0) {
        next = floodReveal(idx, board);
      } else {
        next = [...board];
        next[idx] = { ...cell, isRevealed: true };
      }

      const won = next.every((c) => c.isBomb || c.isRevealed);
      if (won) {
        setBoard(next);
        setStatus("won");
        Alert.alert("🎉 You Win!", "All safe cells revealed!", [
          { text: "New Game", onPress: handleRegenerate },
        ]);
      } else {
        setBoard(next);
        setStatus(startStatus);
      }
    },
    [board, status, flagMode, floodReveal, handleRegenerate],
  );

  const renderCell = (cell: Cell, idx: number) => {
    let bg = "#c0c0c0";
    let content: string = "";
    let textColor = "#000";

    if (cell.isRevealed) {
      bg = cell.isBomb ? "#ff4444" : "#e0e0e0";
      if (cell.isBomb) {
        content = "💣";
      } else if (cell.neighborCount > 0) {
        content = String(cell.neighborCount);
        textColor = NUMBER_COLORS[cell.neighborCount] ?? "#000";
      }
    } else if (cell.isFlagged) {
      content = "🚩";
    }

    const cellSize = Math.min(38, Math.floor(340 / cols));

    return (
      <TouchableOpacity
        key={idx}
        onPress={() => handleCellPress(idx)}
        activeOpacity={0.7}
        style={[
          styles.cell,
          { width: cellSize, height: cellSize, backgroundColor: bg },
          !cell.isRevealed && styles.cellUnrevealed,
        ]}
      >
        <Text
          style={[
            styles.cellText,
            { color: textColor, fontSize: cellSize * 0.45 },
          ]}
        >
          {content}
        </Text>
      </TouchableOpacity>
    );
  };

  const statusLabel =
    status === "won"
      ? "🎉 You Win!"
      : status === "lost"
        ? "💥 Game Over"
        : status === "playing"
          ? "🕹️ Playing"
          : "🆕 New Game";

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.container}>
        <Text style={styles.title}>💣 Minesweeper</Text>

        <View style={styles.statusBar}>
          <Text style={styles.statusText}>{statusLabel}</Text>
          <Text style={styles.mineCounter}>💣 {remainingBombs}</Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            {Array.from({ length: rows }, (_, r) => (
              <View key={r} style={styles.row}>
                {Array.from({ length: cols }, (_, c) =>
                  renderCell(board[r * cols + c], r * cols + c),
                )}
              </View>
            ))}
          </View>
        </ScrollView>

        <TouchableOpacity
          style={[styles.flagBtn, flagMode && styles.flagBtnActive]}
          onPress={() => setFlagMode((f) => !f)}
        >
          <Text style={styles.flagBtnText}>
            {flagMode
              ? "🚩 Flag Mode ON  (tap to switch)"
              : "👆 Reveal Mode  (tap to flag)"}
          </Text>
        </TouchableOpacity>

        <View style={styles.controls}>
          <Text style={styles.controlsTitle}>Settings</Text>

          <View style={styles.inputRow}>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Rows (5–15)</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={rowsInput}
                onChangeText={setRowsInput}
                maxLength={2}
              />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Cols (5–15)</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={colsInput}
                onChangeText={setColsInput}
                maxLength={2}
              />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Bombs</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={bombInput}
                onChangeText={setBombInput}
                maxLength={3}
              />
            </View>
          </View>

          <TouchableOpacity style={styles.regenBtn} onPress={handleRegenerate}>
            <Text style={styles.regenText}>🔄 REGENERATE</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    backgroundColor: "#1a1a2e",
  },
  container: {
    padding: 16,
    alignItems: "center",
  },
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: "#e0e0e0",
    marginTop: 12,
    marginBottom: 12,
    letterSpacing: 1,
  },
  statusBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#16213e",
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    width: "100%",
    marginBottom: 12,
  },
  statusText: {
    color: "#e0e0e0",
    fontSize: 16,
    fontWeight: "600",
  },
  mineCounter: {
    color: "#ff6b6b",
    fontSize: 18,
    fontWeight: "700",
  },
  row: {
    flexDirection: "row",
  },
  cell: {
    alignItems: "center",
    justifyContent: "center",
    margin: 1,
    borderRadius: 3,
  },
  cellUnrevealed: {
    backgroundColor: "#4a4e69",
    borderTopColor: "#9a9ec7",
    borderLeftColor: "#9a9ec7",
    borderBottomColor: "#2c2f45",
    borderRightColor: "#2c2f45",
    borderWidth: 2,
  },
  cellText: {
    fontWeight: "700",
    textAlign: "center",
  },
  flagBtn: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    backgroundColor: "#16213e",
    borderWidth: 1,
    borderColor: "#4a4e69",
  },
  flagBtnActive: {
    backgroundColor: "#c0392b",
    borderColor: "#e74c3c",
  },
  flagBtnText: {
    color: "#e0e0e0",
    fontSize: 14,
    fontWeight: "600",
  },
  controls: {
    marginTop: 16,
    backgroundColor: "#16213e",
    borderRadius: 12,
    padding: 16,
    width: "100%",
  },
  controlsTitle: {
    color: "#9a9ec7",
    fontSize: 13,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 10,
  },
  inputRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  inputGroup: {
    flex: 1,
    alignItems: "center",
  },
  label: {
    color: "#9a9ec7",
    fontSize: 11,
    marginBottom: 4,
  },
  input: {
    backgroundColor: "#0f3460",
    color: "#e0e0e0",
    borderRadius: 8,
    textAlign: "center",
    paddingVertical: 8,
    fontSize: 16,
    fontWeight: "600",
    width: "100%",
  },
  regenBtn: {
    backgroundColor: "#378ADD",
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
  },
  regenText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 14,
    letterSpacing: 0.5,
  },
});
