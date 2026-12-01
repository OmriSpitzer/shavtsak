import type { Response } from 'express';
import type { ApiErrorBody } from '../shared/systemTypes.tsx';

// Send an error response
export function sendError(res: Response, status: number, code: string, message: string): void {
  console.error(`Error [${status}] ${code}: ${message}\n\n`);
  const body: ApiErrorBody = { code, message };
  res.status(status).json(body);
}
