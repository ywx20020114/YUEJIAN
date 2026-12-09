import { NextResponse } from "next/server";
import { ZodError } from "zod";

/**
 * 统一企业级 API 响应结构封装。
 * 所有接口遵循 `{ ok: boolean, data?: T, error?: { code, message, details? } }` 格式。
 */

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 400, code = "BAD_REQUEST") {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function okResponse<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function errorResponse(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: err.code,
          message: err.message,
        },
      },
      { status: err.statusCode }
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: err.errors[0]?.message || "请求参数格式有误",
          details: err.errors,
        },
      },
      { status: 400 }
    );
  }

  console.error("[API_ERROR]", err);
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "服务器内部开小差了，请稍后重试",
      },
    },
    { status: 500 }
  );
}
