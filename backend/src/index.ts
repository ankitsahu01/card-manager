import express, { Request, Response } from "express";

const app = express();

app.use(express.json());

// Minimal CORS for separate Vercel frontend origin
const normalizeOrigin = (value?: string): string => {
  const trimmed = value?.trim();
  if (!trimmed || trimmed === "*") return "*";
  try {
    return new URL(trimmed).origin;
  } catch {
    return trimmed.replace(/\/+$/, "");
  }
};

const allowedOrigin = normalizeOrigin(process.env.CORS_ORIGIN);

app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

app.get("/", (_req: Request, res: Response) => {
  res.json({ status: "ok", service: "card-manager-backend" });
});

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

if (!process.env.VERCEL) {
  const port = Number(process.env.PORT) || 3001;
  app.listen(port, () => {
    console.log(`Backend listening on http://localhost:${port}`);
  });
}

export default app;
