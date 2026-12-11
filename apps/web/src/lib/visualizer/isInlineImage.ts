/** True when the image is inline data (data URL or raw base64), false for http(s) URLs or null. */
export function isInlineImage(image: string | null): boolean {
  return image !== null && !/^https?:\/\//i.test(image);
}
