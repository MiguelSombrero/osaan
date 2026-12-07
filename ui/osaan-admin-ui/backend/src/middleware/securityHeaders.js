// The same three headers as the frontend's nginx (frontend/default.conf).
// frame-ancestors stops another site from framing the app (clickjacking).
export function securityHeaders(_req, res, next) {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy': "frame-ancestors 'none'",
  });
  next();
}
