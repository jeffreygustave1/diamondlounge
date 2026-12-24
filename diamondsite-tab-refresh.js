/* Explicit refresh of this document when hosted by the DiamondSite browser.
 * Never accept a URL, credentials, identity, or arbitrary command. */
(() => {
  if (window.parent === window) return;
  window.addEventListener('message', event => {
    if (event.origin !== 'https://diamondsite.pages.dev' || event.source !== window.parent) return;
    const request = event.data;
    if (request === null || typeof request !== 'object' || Array.isArray(request) ||
        Object.keys(request).length !== 1 || request.type !== 'diamondsite:refresh-current-document') return;
    // Reload the page's own current URL and original browsing context.
    // Never move identity or storage across origins.
    window.location.reload();
  });
})();
