import type { Response } from "express";
import { ApiResponse } from "../types/api-response.types.js";

export function successResponse<T>(
  res: Response,
  message: string,
  data: T,
  statusCode = 200,
) {
  const response: ApiResponse<T> = {
    success: true,
    message,
    data,
    error: null,
  };

  return res.status(statusCode).json(response);
}

export function errorResponse(
  res: Response,
  message: string,
  error: string,
  statusCode = 400,
) {
  const response: ApiResponse<null> = {
    success: false,
    message,
    data: null,
    error,
  };

  return res.status(statusCode).json(response);
}
