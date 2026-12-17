export const SANDBOX_CSP_POLICY =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:;";

/**
 * Strips any existing CSP meta tags from untrusted HTML and injects the strict
 * sandbox CSP blocking all outbound network calls and parent origin access.
 */
export function injectSandboxCsp(rawHtml: string): string {
  const withoutExistingCsp = rawHtml.replace(
    /<meta[^>]*http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/gi,
    '',
  );

  const cspTag = `<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP_POLICY}" />`;

  if (/<head[^>]*>/i.test(withoutExistingCsp)) {
    return withoutExistingCsp.replace(/<head([^>]*)>/i, `<head$1>\n    ${cspTag}`);
  }

  if (/<html[^>]*>/i.test(withoutExistingCsp)) {
    return withoutExistingCsp.replace(/<html([^>]*)>/i, `<html$1>\n  <head>\n    ${cspTag}\n  </head>`);
  }

  return `<!doctype html><html><head>${cspTag}</head><body>${withoutExistingCsp}</body></html>`;
}
