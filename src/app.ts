import express from "express";
import routes from "./routes/index.js";
import { errorResponse } from "./utils/api-response.js";

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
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
    console.error(error);
    return errorResponse(res, "Internal server error", "An unexpected error occurred", 500);
  },
);

export default app;
