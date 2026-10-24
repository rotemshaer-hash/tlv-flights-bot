// El Al and Israir do not fly Friday evening through Saturday. This flags
// dates that fall on those days so the traveler isn't surprised at booking.

export function shabbatWarning(dateStr, label) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  const day = d.getUTCDay(); // 0 = Sunday ... 5 = Friday, 6 = Saturday
  if (day === 5) {
    return `⚠️ ${label} ביום שישי - אל על וישראייר לא טסות אחרי אמצע היום. ודא שעת טיסה לפני השקיעה, או שזו חברה זרה/ארקיע.`;
  }
  if (day === 6) {
    return `⚠️ ${label} בשבת - אל על וישראייר לא טסות בשבת בכלל. ארקיע או חברה זרה הן האופציה.`;
  }
  return null;
}
