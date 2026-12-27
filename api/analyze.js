import { spawn } from "child_process";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "POST only" });
  }

  const { fen, depth = 15 } = req.body || {};

  if (!fen) {
    return res.status(400).json({ error: "FEN required" });
  }

  return res.status(501).json({
    error: "Stockfish engine integration pending"
  });
}
