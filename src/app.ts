import express from "express";
import helmet from "helmet";
import routes from "./routes/index.js";
import { errorResponse } from "./utils/api-response.js";

const app = express();

app.set("trust proxy", 1);
app.use(helmet());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use("/api", routes);

app.get("/health", (_req, res) => {
  res.json({
    success: true,
    message: "API is running",
    data: null,
    error: null,
  });
});

app.use(
  (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    if (
      typeof error === "object" &&
      error !== null &&
      "type" in error &&
      error.type === "entity.too.large"
    ) {
      return errorResponse(res, "Request body too large", "Payload exceeds the 1mb limit", 413);
    }

    console.error(error);
    return errorResponse(res, "Internal server error", "An unexpected error occurred", 500);
  },
);

export default app;
