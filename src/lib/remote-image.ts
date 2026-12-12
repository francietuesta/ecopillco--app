/** true only for URLs any device can download (http/https). */
export function isRemoteImage(url: string | null | undefined): url is string {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}
