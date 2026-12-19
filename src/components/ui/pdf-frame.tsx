/**
 * En Android/iOS el PDF se abre con el visor nativo (`previewCampaignPdf`),
 * así que no se incrusta un iframe.
 */
export function PdfFrame(_props: { url: string; title?: string }) {
  return null;
}
