"use client";

import { useEffect, useState } from "react";
import { Chess, Square } from "chess.js";

const CELL = 48;
const LIGHT = "#e4e8f0";
const DARK = "#5b6a7e";
const SELECTED_BG = "#10b981";
const TARGET_BG = "#fbbf24";

interface PuzzleBoardProps {
  fen?: string;
  onMove?: (san: string) => void;
}

export default function PuzzleBoard({
  fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  onMove,
}: PuzzleBoardProps) {
  const [selected, setSelected] = useState<Square | null>(null);
  const [targets, setTargets] = useState<Square[]>([]);
  const [cells, setCells] = useState<{
    sq: Square;
    file: number;
    rank: number;
    piece: string | null;
  }[]>([]);

  useEffect(() => {
    const c = new Chess(fen);
    const board: { sq: Square; file: number; rank: number; piece: string | null }[] = [];
    for (let rank = 0; rank < 8; rank++) {
      for (let file = 0; file < 8; file++) {
        const sq = (String.fromCharCode(97 + file) + (8 - rank)) as Square;
        const p = c.get(sq);
        board.push({
          sq,
          file,
          rank,
          piece: p ? (p.color === "w" ? "w" : "b") + p.type.toUpperCase() : null,
        });
      }
    }
    setCells(board);
  }, [fen]);

  const selectSquare = (sq: Square) => {
    const c = new Chess(fen);
    if (selected === null) {
      const p = c.get(sq);
      if (p) {
        setSelected(sq);
        setTargets(c.moves({ square: sq, verbose: true }).map((m) => m.to as Square));
      }
    } else if (targets.includes(sq)) {
      const fromSq = selected as Square;
      const move = c.move({ from: fromSq, to: sq });
      onMove?.(move.san);
      setSelected(null);
      setTargets([]);
    } else {
      const p = c.get(sq);
      if (p) {
        setSelected(sq);
        setTargets(c.moves({ square: sq, verbose: true }).map((m) => m.to as Square));
      } else {
        setSelected(null);
        setTargets([]);
      }
    }
  };

  const isLight = (file: number, rank: number) => (file + rank) % 2 === 0;

  return (
    <div className="flex flex-col items-center gap-2 select-none">
      <div className={`grid grid-cols-8 gap-0 w-[${CELL * 8}px] h-[${CELL * 8}px]`}>
        {cells.map((cell) => {
          const isTarget = targets.includes(cell.sq);
          const isSelected = selected === cell.sq;
          const bg = isSelected
            ? SELECTED_BG
            : isTarget
            ? TARGET_BG
            : isLight(cell.file, cell.rank)
            ? LIGHT
            : DARK;
          return (
            <div
              key={`${cell.file}-${cell.rank}`}
              onClick={() => selectSquare(cell.sq)}
              className={`w-[${CELL}px] h-[${CELL}px] flex items-center justify-center rounded cursor-pointer select-none`}
              style={{ backgroundColor: bg }}
            >
              {cell.piece && (
                <img
                  src={`https://lichess1.org/${cell.piece}.svg`}
                  alt={cell.piece}
                  width={36}
                  height={36}
                  draggable={false}
                  className="select-none"
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
