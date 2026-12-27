
import { spawn } from "child_process";
import path from "path";
import readline from "readline";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "POST only" });
  }

  let body = req.body || {};

  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: "Invalid JSON" });
    }
  }

  const { fen, depth = 10 } = body;

  if (
    typeof fen !== "string" ||
    fen.trim().split(/\s+/).length !== 6 ||
    !/^[rnbqkpRNBQKP1-8/]+$/.test(fen.split(" ")[0])
  ) {
    return res.status(400).json({ error: "Invalid FEN" });
  }

  const searchDepth = Math.max(
    1,
    Math.min(Number(depth) || 10, 18)
  );

  const enginePath = path.join(
    process.cwd(),
    "node_modules",
    "stockfish",
    "src",
    "stockfish-nnue-16-single.js"
  );

  let engine;
  let finished = false;
  let bestScore = null;
  let actualDepth = 0;

  const finish = (status, data) => {
    if (finished) return;
    finished = true;
    clearTimeout(timeout);

    if (engine && !engine.killed) {
      engine.kill();
    }

    return res.status(status).json(data);
  };

  const timeout = setTimeout(() => {
    finish(504, { error: "Engine timeout" });
  }, 25000);

  try {
    engine = spawn(process.execPath, [enginePath], {
      cwd: path.dirname(enginePath),
      stdio: ["pipe", "pipe", "pipe"]
    });

    const reader = readline.createInterface({
      input: engine.stdout
    });

    let stage = "uci";

    reader.on("line", (line) => {
      if (finished) return;

      if (stage === "uci" && line === "uciok") {
        stage = "ready";
        engine.stdin.write("isready\n");
        return;
      }

      if (stage === "ready" && line === "readyok") {
        stage = "search";
        engine.stdin.write(`position fen ${fen}\n`);
        engine.stdin.write(`go depth ${searchDepth}\n`);
        return;
      }

      if (stage === "search") {
        const depthMatch = line.match(/\bdepth (\d+)/);
        const scoreMatch = line.match(
          /\bscore (cp|mate) (-?\d+)/
        );

        if (depthMatch && scoreMatch) {
          const currentDepth = Number(depthMatch[1]);

          if (currentDepth >= actualDepth) {
            actualDepth = currentDepth;

            if (scoreMatch[1] === "cp") {
              bestScore = {
                evaluation: Number(scoreMatch[2]) / 100,
                mate: null
              };
            } else {
              bestScore = {
                evaluation: 0,
                mate: Number(scoreMatch[2])
              };
            }
          }
        }

        const bestMoveMatch = line.match(
          /^bestmove\s+(\S+)(?:\s+ponder\s+(\S+))?/
        );

        if (bestMoveMatch) {
          finish(200, {
            success: true,
            analysis: {
              bestMove: bestMoveMatch[1],
              ponder: bestMoveMatch[2] || null,
              evaluation: bestScore?.evaluation ?? 0,
              mate: bestScore?.mate ?? null,
              depth: actualDepth
            },
            meta: {
              fallbackUsed: false,
              alternativeUsed: false,
              cached: false
            }
          });
        }
      }
    });

    engine.on("error", (error) => {
      finish(500, { error: error.message });
    });

    engine.on("close", (code) => {
      if (!finished) {
        finish(500, {
          error: `Engine stopped unexpectedly (${code})`
        });
      }
    });

    engine.stdin.write("uci\n");

  } catch (error) {
    finish(500, { error: error.message });
  }
}
