import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";

/**
 * Abre o checkout do Mercado Pago.
 * - Aplicativo Android: navegador interno do Capacitor.
 * - Site: na mesma aba (janelas abertas depois de um "await" são bloqueadas
 *   pelos navegadores, e o Mercado Pago devolve o usuário ao site no final).
 */
export async function openCheckout(url: string): Promise<void> {
  const safeUrl = url.trim();
  if (!/^https:\/\/([a-z0-9-]+\.)*(mercadopago|mercadolivre|mercadolibre)\.com(\.br)?\//i.test(safeUrl)) {
    throw new Error("Endereço de pagamento inválido.");
  }
  if (Capacitor.isNativePlatform()) {
    await Browser.open({ url: safeUrl, presentationStyle: "fullscreen" });
    return;
  }
  window.location.assign(safeUrl);
}
