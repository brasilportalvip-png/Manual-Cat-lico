import type { NextFunction, Request, Response } from "express";
import {
  InvalidWebhookSignatureError,
  WebhookSignatureValidator,
} from "mercadopago";

function firstHeaderValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] || "";
  }

  return value || "";
}

function getWebhookDataId(req: Request): string {
  const queryDataId = req.query["data.id"];
  const queryDataIdUnderscore = req.query.data_id;

  if (typeof queryDataId === "string" && queryDataId.trim()) {
    return queryDataId.trim();
  }

  if (
    typeof queryDataIdUnderscore === "string" &&
    queryDataIdUnderscore.trim()
  ) {
    return queryDataIdUnderscore.trim();
  }

  const bodyDataId = req.body?.data?.id;
  const bodyId = req.body?.id;

  if (bodyDataId !== undefined && bodyDataId !== null) {
    return String(bodyDataId).trim();
  }

  if (bodyId !== undefined && bodyId !== null) {
    return String(bodyId).trim();
  }

  return "";
}

/**
 * Confirma que a notificação foi assinada pelo Mercado Pago.
 *
 * Variável obrigatória na Vercel:
 * MERCADO_PAGO_WEBHOOK_SECRET
 */
export function validateMercadoPagoWebhook(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET?.trim();

  if (!secret) {
    console.error(
      "[MERCADO_PAGO_WEBHOOK] MERCADO_PAGO_WEBHOOK_SECRET não configurada."
    );

    res.status(503).json({
      received: false,
      error: "Proteção do webhook ainda não configurada.",
      requestId: res.locals.requestId,
    });
    return;
  }

  const xSignature = firstHeaderValue(req.headers["x-signature"]);
  const xRequestId = firstHeaderValue(req.headers["x-request-id"]);
  const dataId = getWebhookDataId(req);

  if (!xSignature || !xRequestId || !dataId) {
    console.warn("[MERCADO_PAGO_WEBHOOK] Cabeçalhos obrigatórios ausentes.", {
      requestId: res.locals.requestId,
      hasSignature: Boolean(xSignature),
      hasRequestId: Boolean(xRequestId),
      hasDataId: Boolean(dataId),
    });

    res.status(401).json({
      received: false,
      error: "Notificação não autenticada.",
      requestId: res.locals.requestId,
    });
    return;
  }

  try {
    WebhookSignatureValidator.validate({
      xSignature,
      xRequestId,
      dataId,
      secret,
    });

    next();
  } catch (error) {
    if (error instanceof InvalidWebhookSignatureError) {
      console.warn("[MERCADO_PAGO_WEBHOOK] Assinatura inválida.", {
        requestId: res.locals.requestId,
        dataId,
      });

      res.status(401).json({
        received: false,
        error: "Assinatura do webhook inválida.",
        requestId: res.locals.requestId,
      });
      return;
    }

    next(error);
  }
}
