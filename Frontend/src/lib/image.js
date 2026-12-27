/**
 * Resize a catalogue photo at the CDN instead of downloading the full file.
 * Handles the two hosts the shop uses: Unsplash (seed data) and Cloudinary (admin uploads).
 */
export function sized(url, width) {
  if (!url) return '';
  try {
    const u = new URL(url);
    if (u.hostname === 'images.unsplash.com') {
      u.searchParams.set('w', String(width));
      u.searchParams.set('q', '75');
      u.searchParams.set('auto', 'format');
      u.searchParams.delete('fm');
      return u.toString();
    }
    if (u.hostname === 'res.cloudinary.com' && u.pathname.includes('/image/upload/')) {
      u.pathname = u.pathname.replace('/image/upload/', `/image/upload/f_auto,q_auto,c_limit,w_${width}/`);
      return u.toString();
    }
    return url;
  } catch {
    return url;
  }
}

export function srcSet(url, widths) {
  if (!url) return undefined;
  const resizable = /images\.unsplash\.com|res\.cloudinary\.com/.test(url);
  if (!resizable) return undefined;
  return widths.map((w) => `${sized(url, w)} ${w}w`).join(', ');
}
