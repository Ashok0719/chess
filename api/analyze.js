
export default function handler(req, res) {
  if (req.method === "GET") {
    return res.status(200).json({
      status: "ChessHelper backend is running"
    });
  }

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const { fen } = req.body || {};

  if (!fen) {
    return res.status(400).json({
      error: "FEN position is required"
    });
  }

  return res.status(200).json({
    message: "Position received successfully",
    fen
  });
}
