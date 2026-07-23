import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from "@nestjs/common";
import type { Request, Response } from "express";
import { ZodError } from "zod";

export class ApiException extends HttpException {
  constructor(status: number, code: string, message: string, details?: unknown) {
    super({ code, message, ...(details === undefined ? {} : { details }) }, status);
  }
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (error instanceof ZodError) return response.status(400).json({ code: "VALIDATION_ERROR", message: "Request validation failed", details: error.issues });
    if (error instanceof HttpException) {
      const body = error.getResponse();
      return response.status(error.getStatus()).json(typeof body === "string" ? { code: "HTTP_ERROR", message: body } : body);
    }
    console.error("request_failed", error instanceof Error ? { name: error.name, message: error.message } : { name: "UnknownError" });
    return response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ code: "INTERNAL_ERROR", message: "The request could not be completed" });
  }
}

export function bearer(req: Request) {
  const value = req.header("authorization") ?? "";
  return value.startsWith("Bearer ") ? value.slice(7) : "";
}
