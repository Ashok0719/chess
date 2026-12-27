import { spawn } from "child_process";
import path from "path";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "POST only" });
  }

  const { fen, depth = 15 } = req.body || {};

  if (!fen) {
    return res.status(400).json({ error: "FEN required" });
  }

  const enginePath = path.join(
    process.cwd(),
    "node_modules/stockfish/src/stockfish-nnue-16-single.js"
  );

  const engine = spawn(process.execPath, [enginePath]);

  let output = "";
  let finished = false;

  const timeout = setTimeout(() => {
    if (!finished) {
      finished = true;
      engine.kill();
      res.status(504).json({ error: "Engine timeout" });
    }
  }, 25000);

  engine.stdout.on("data", (data) => {
    output += data.toString();

    const match = output.match(/bestmove\s+(\S+)(?:\s+ponder\s+(\S+))?/);

    if (match && !finished) {
      finished = true;
      clearTimeout(timeout);
      engine.kill();

      res.status(200).json({
        success: true,
        analysis: {
          bestMove: match[1],
          ponder: match[2] || null,
          evaluation: 0,
          mate: null,
          depth: Number(depth)
        },
        meta: {
          fallbackUsed: false,
          alternativeUsed: false,
          cached: false
        }
      });
    }
  });

  engine.on("error", (error) => {
    if (!finished) {
      finished = true;
      clearTimeout(timeout);
      res.status(500).json({ error: error.message });
    }
  });

  engine.stdin.write("uci\n");
  engine.stdin.write("isready\n");
  engine.stdin.write(`position fen ${fen}\n`);
  engine.stdin.write(`go depth ${Math.min(Number(depth) || 15, 20)}\n`);
}