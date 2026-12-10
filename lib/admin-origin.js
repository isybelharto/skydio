export function adminOriginAllowed(req) {
  const configured=process.env.SKYDIO_ADMIN_ORIGIN;
  if(configured)return req.headers.origin===configured;
  return ['127.0.0.1:4180','127.0.0.1:4193'].includes(req.headers.host)
    && req.headers.origin==='http://'+req.headers.host;
}
