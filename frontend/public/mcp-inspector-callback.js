(() => {
  const url = new URL(window.location.href);
  let callback = url.href;
  const params = url.searchParams;
  const status = document.getElementById('status');
  const button = document.getElementById('copy');
  // Keep the single-use code in memory only, out of the address bar and subsequent referrers.
  window.history.replaceState(null, '', url.pathname);
  if (params.has('error') || params.getAll('code').length !== 1 || !params.get('code')
      || params.getAll('state').length !== 1 || !params.get('state')) {
    callback = '';
    status.textContent = 'No complete authorization response was received. Start again from the local inspector.';
    return;
  }
  status.textContent = 'Authorization received. Copy the callback promptly; the single-use code expires after two minutes.';
  button.disabled = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(callback);
      status.textContent = 'Copied. Return to the local inspector and click Use copied callback.';
    } catch {
      status.textContent = 'Clipboard access was denied. Allow clipboard access for this page and try again.';
    }
  });
  window.addEventListener('pagehide', () => { callback = ''; button.disabled = true; });
})();
