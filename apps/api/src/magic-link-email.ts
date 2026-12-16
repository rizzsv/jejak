const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

/** Plain transactional email: one sentence, one button, a fallback link. No marketing copy. */
export function renderMagicLinkEmail(url: string): { subject: string; html: string; text: string } {
  const safeUrl = escapeHtml(url);
  const subject = "Link masuk ke Jejak";
  const text = [
    "Buka link ini untuk masuk ke Jejak. Link berlaku 15 menit dan hanya bisa dipakai sekali.",
    "",
    url,
    "",
    "Kalau kamu tidak meminta link ini, abaikan email ini.",
  ].join("\n");
  const html = `<!doctype html>
<html lang="id">
  <body style="margin:0;padding:24px;background:#ffffff;color:#18181b;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;">
    <p style="margin:0 0 16px;">Klik tombol di bawah untuk masuk ke Jejak. Link berlaku 15 menit dan hanya bisa dipakai sekali.</p>
    <p style="margin:0 0 24px;">
      <a href="${safeUrl}" style="display:inline-block;padding:12px 16px;border-radius:6px;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:600;">Masuk ke Jejak</a>
    </p>
    <p style="margin:0 0 8px;color:#52525b;font-size:14px;">Kalau tombol tidak bisa diklik, buka link ini:</p>
    <p style="margin:0 0 24px;font-size:14px;word-break:break-all;"><a href="${safeUrl}" style="color:#0f766e;">${safeUrl}</a></p>
    <p style="margin:0;color:#52525b;font-size:14px;">Kalau kamu tidak meminta link ini, abaikan email ini.</p>
  </body>
</html>`;
  return { subject, html, text };
}
