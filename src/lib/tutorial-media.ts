import { Linking, Platform } from 'react-native';
import { previewCampaignPdf } from '@/lib/campaign-pdf';

/**
 * Tutorial completo «Cómo funciona la app», disponible en video y PDF.
 *
 * Los archivos viven en `public/tutoriales/` y se publican junto con la app
 * web (o en el dominio público configurado en EXPO_PUBLIC_SITE_URL).
 */
const VIDEO_FILE = 'como-funciona-la-app.mp4';
const PDF_FILE = 'como-funciona-la-app.pdf';
const PDF_NAME = 'EcoPillco-Tutorial-Ciudadano.pdf';
const CONDUCTOR_PDF_FILE = 'como-funciona-la-app-conductor.pdf';
const CONDUCTOR_PDF_NAME = 'EcoPillco-Tutorial-Conductor.pdf';
/** Versión del PDF: cambia la URL para evitar que el navegador muestre una copia vieja. */
const PDF_VERSION = '20261222';
const FALLBACK_SITE_URL = 'https://ecopillco.com';

function siteBaseUrl(): string {
  const configured = (process.env.EXPO_PUBLIC_SITE_URL || FALLBACK_SITE_URL).trim().replace(/\/+$/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return configured;
}

export function tutorialMediaUrl(file: string): string {
  return `${siteBaseUrl()}/tutoriales/${encodeURIComponent(file)}`;
}

export async function openVideoTutorial(): Promise<void> {
  const url = tutorialMediaUrl(VIDEO_FILE);
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  await Linking.openURL(url);
}

export async function openPdfTutorial(): Promise<void> {
  const url = `${tutorialMediaUrl(PDF_FILE)}?v=${PDF_VERSION}`;
  await previewCampaignPdf(url, PDF_NAME);
}

export async function openConductorPdfTutorial(): Promise<void> {
  const url = `${tutorialMediaUrl(CONDUCTOR_PDF_FILE)}?v=${PDF_VERSION}`;
  await previewCampaignPdf(url, CONDUCTOR_PDF_NAME);
}
