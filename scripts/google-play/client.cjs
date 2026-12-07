const api = 'https://androidpublisher.googleapis.com';

function playClient(token) {
  return async (method, endpoint, body, mediaType = 'application/octet-stream') => {
    const binary = Buffer.isBuffer(body);
    const headers = { Authorization: 'Bearer ' + token };
    if (body !== undefined) headers['Content-Type'] = binary ? mediaType : 'application/json';
    const response = await fetch(api + endpoint, {
      method, headers, body: binary ? body : JSON.stringify(body),
      redirect: 'error', signal: AbortSignal.timeout(binary ? 600_000 : 60_000)
    });
    const text = await response.text();
    if (!response.ok) {
      let message;
      try { message = JSON.parse(text).error.message; } catch { /* Some upload errors have no JSON body. */ }
      throw Error('Google Play HTTP ' + response.status + ': ' + (message || response.statusText));
    }
    return text ? JSON.parse(text) : {};
  };
}

module.exports = { playClient };
