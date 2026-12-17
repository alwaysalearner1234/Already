export type DiffLineType = 'unchanged' | 'added' | 'removed';

export interface DiffLine {
  type: DiffLineType;
  oldLineNum: number | null;
  newLineNum: number | null;
  text: string;
}

export interface SideBySideRow {
  left: { lineNum: number | null; text: string; type: 'unchanged' | 'removed' | 'empty' };
  right: { lineNum: number | null; text: string; type: 'unchanged' | 'added' | 'empty' };
}

export interface DiffResult {
  lines: DiffLine[];
  rows: SideBySideRow[];
  addedCount: number;
  removedCount: number;
}

export function computeLineDiff(oldText: string, newText: string): DiffResult {
  const oldLines = oldText.replace(/\r\n/g, '\n').split('\n');
  const newLines = newText.replace(/\r\n/g, '\n').split('\n');

  const n = oldLines.length;
  const m = newLines.length;

  // Guard against quadratic memory on unexpectedly massive inputs
  if (n * m > 2_500_000) {
    const lines: DiffLine[] = [
      ...oldLines.map((text, idx) => ({
        type: 'removed' as const,
        oldLineNum: idx + 1,
        newLineNum: null,
        text,
      })),
      ...newLines.map((text, idx) => ({
        type: 'added' as const,
        oldLineNum: null,
        newLineNum: idx + 1,
        text,
      })),
    ];
    return {
      lines,
      rows: buildSideBySideRows(lines),
      addedCount: newLines.length,
      removedCount: oldLines.length,
    };
  }

  // Standard LCS DP table using Int32Array for fast execution
  const cols = m + 1;
  const dp = new Int32Array((n + 1) * cols);

  for (let i = n - 1; i >= 0; i--) {
    const rowOffset = i * cols;
    const nextRowOffset = (i + 1) * cols;
    const lineA = oldLines[i];
    for (let j = m - 1; j >= 0; j--) {
      if (lineA === newLines[j]) {
        dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
      } else {
        const down = dp[nextRowOffset + j];
        const right = dp[rowOffset + j + 1];
        dp[rowOffset + j] = down >= right ? down : right;
      }
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let addedCount = 0;
  let removedCount = 0;

  while (i < n && j < m) {
    if (oldLines[i] === newLines[j]) {
      lines.push({
        type: 'unchanged',
        oldLineNum: i + 1,
        newLineNum: j + 1,
        text: oldLines[i],
      });
      i++;
      j++;
    } else if (dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)]) {
      lines.push({
        type: 'removed',
        oldLineNum: i + 1,
        newLineNum: null,
        text: oldLines[i],
      });
      removedCount++;
      i++;
    } else {
      lines.push({
        type: 'added',
        oldLineNum: null,
        newLineNum: j + 1,
        text: newLines[j],
      });
      addedCount++;
      j++;
    }
  }

  while (i < n) {
    lines.push({
      type: 'removed',
      oldLineNum: i + 1,
      newLineNum: null,
      text: oldLines[i],
    });
    removedCount++;
    i++;
  }

  while (j < m) {
    lines.push({
      type: 'added',
      oldLineNum: null,
      newLineNum: j + 1,
      text: newLines[j],
    });
    addedCount++;
    j++;
  }

  return {
    lines,
    rows: buildSideBySideRows(lines),
    addedCount,
    removedCount,
  };
}

function buildSideBySideRows(lines: DiffLine[]): SideBySideRow[] {
  const rows: SideBySideRow[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const line = lines[idx];
    if (line.type === 'unchanged') {
      rows.push({
        left: { lineNum: line.oldLineNum, text: line.text, type: 'unchanged' },
        right: { lineNum: line.newLineNum, text: line.text, type: 'unchanged' },
      });
      idx++;
      continue;
    }

    // Pair consecutive removed + added blocks side by side
    const removedBlock: DiffLine[] = [];
    const addedBlock: DiffLine[] = [];
    while (idx < lines.length && lines[idx].type === 'removed') {
      removedBlock.push(lines[idx]);
      idx++;
    }
    while (idx < lines.length && lines[idx].type === 'added') {
      addedBlock.push(lines[idx]);
      idx++;
    }

    const maxLen = Math.max(removedBlock.length, addedBlock.length);
    for (let k = 0; k < maxLen; k++) {
      const rem = removedBlock[k];
      const add = addedBlock[k];
      rows.push({
        left: rem
          ? { lineNum: rem.oldLineNum, text: rem.text, type: 'removed' }
          : { lineNum: null, text: '', type: 'empty' },
        right: add
          ? { lineNum: add.newLineNum, text: add.text, type: 'added' }
          : { lineNum: null, text: '', type: 'empty' },
      });
    }
  }

  return rows;
}
