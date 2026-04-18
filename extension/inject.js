(function() {
  if (window.BV_INJECTED) return;
  window.BV_INJECTED = true;

  var origFetch = window.fetch;
  var origOpen = XMLHttpRequest.prototype.open;
  var origSend = XMLHttpRequest.prototype.send;
  var xhrUrls = new WeakMap();

  function isApiUrl(u) { return typeof u === 'string' && (u.includes('/graphql/') || u.includes('/i/api/') || u.includes('/2/timeline')); }
  
  function sendData(d) {
    try { window.postMessage({ type: 'BV_INTERCEPT', data: d }, '*'); } catch(e){}
  }

  window.fetch = async function () {
    var args = Array.prototype.slice.call(arguments);
    var r = await origFetch.apply(this, args);
    try {
      var u = args[0] instanceof window.Request ? args[0].url : String(args[0]);
      if (isApiUrl(u)) {
        window.postMessage({ type: 'BV_API_CALL' }, '*');
        var ct = r.headers.get('content-type') || '';
        if (ct.includes('json')) {
          var clone = r.clone();
          var d = await clone.json();
          sendData(d);
        }
      }
    } catch (e) { }
    return r;
  };

  XMLHttpRequest.prototype.open = function () {
    var args = Array.prototype.slice.call(arguments);
    xhrUrls.set(this, String(args[1] || ''));
    return origOpen.apply(this, args);
  };

  XMLHttpRequest.prototype.send = function () {
    var args = Array.prototype.slice.call(arguments);
    var xhr = this;
    var u = xhrUrls.get(xhr) || '';
    if (isApiUrl(u)) {
      window.postMessage({ type: 'BV_API_CALL' }, '*');
      xhr.addEventListener('load', function () {
        try { sendData(JSON.parse(xhr.responseText)); } catch (ex) { }
      });
    }
    return origSend.apply(this, args);
  };
})();
