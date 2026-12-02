export interface UddoktaPayConfig {
  configured: boolean;
  mode: 'sandbox' | 'production';
  baseUrl: string;
  apiKey: string;
}

export function getUddoktaPayConfig(): UddoktaPayConfig {
  const apiKey = (process.env.UDDOKTAPAY_API_KEY || '').trim();
  const mode = process.env.UDDOKTAPAY_MODE === 'production' ? 'production' : 'sandbox';
  const baseUrl = (
    process.env.UDDOKTAPAY_BASE_URL ||
    (mode === 'production' ? 'https://pay.uddoktapay.com/api' : 'https://sandbox.uddoktapay.com/api')
  ).replace(/\/+$/, '');

  return {
    configured: apiKey.length > 0,
    mode,
    baseUrl,
    apiKey,
  };
}

export async function initiateUddoktaPayCheckout(params: {
  fullName: string;
  email: string;
  amount: number;
  metadata: Record<string, string>;
  redirectUrl: string;
  cancelUrl: string;
  webhookUrl: string;
}): Promise<{
  mode: 'live_gateway';
  paymentUrl: string;
  gatewayInvoiceId?: string;
  rawResponse: Record<string, unknown>;
}> {
  const cfg = getUddoktaPayConfig();
  if (!cfg.configured) {
    throw new Error('UDDOKTAPAY_API_KEY is not configured on the server.');
  }

  const res = await fetch(`${cfg.baseUrl}/checkout-v2`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'RT-UDDOKTAPAY-API-KEY': cfg.apiKey,
    },
    body: JSON.stringify({
      full_name: params.fullName,
      email: params.email,
      amount: String(params.amount),
      metadata: params.metadata,
      redirect_url: params.redirectUrl,
      return_type: 'GET',
      cancel_url: params.cancelUrl,
      webhook_url: params.webhookUrl,
    }),
  });

  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok || !data.status || typeof data.payment_url !== 'string') {
    throw new Error(String(data.message || 'UddoktaPay checkout initiation failed'));
  }

  return {
    mode: 'live_gateway',
    paymentUrl: data.payment_url,
    gatewayInvoiceId: typeof data.invoice_id === 'string' ? data.invoice_id : undefined,
    rawResponse: data,
  };
}

export async function verifyUddoktaPayInvoice(gatewayInvoiceId: string): Promise<{
  verified: boolean;
  status: string;
  paymentMethod: string;
  amount: number;
  rawResponse: Record<string, unknown>;
}> {
  const cfg = getUddoktaPayConfig();
  if (!cfg.configured) {
    throw new Error('UDDOKTAPAY_API_KEY is not configured for live gateway verification.');
  }

  const res = await fetch(`${cfg.baseUrl}/verify-payment`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'RT-UDDOKTAPAY-API-KEY': cfg.apiKey,
    },
    body: JSON.stringify({ invoice_id: gatewayInvoiceId }),
  });

  const data = (await res.json()) as Record<string, unknown>;
  const statusStr = String(data.status || 'ERROR').toUpperCase();
  return {
    verified: statusStr === 'COMPLETED',
    status: statusStr,
    paymentMethod: String(data.payment_method || 'UddoktaPay'),
    amount: Number(data.amount || 0),
    rawResponse: data,
  };
}

export function verifyWebhookSignatureHeader(headerKey: string | undefined): boolean {
  const cfg = getUddoktaPayConfig();
  if (!cfg.configured || !headerKey) return false;
  return headerKey === cfg.apiKey;
}
