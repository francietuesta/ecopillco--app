/** true for URLs any device can display: http(s) or an embedded data:image URL. */
export function isRemoteImage(url: string | null | undefined): url is string {
  if (typeof url !== 'string') return false;
  const clean = url.trim();
  return /^https?:\/\//i.test(clean) || /^data:image\//i.test(clean);
}
