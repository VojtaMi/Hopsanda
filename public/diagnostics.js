/* Záměrně ES5: musí se spustit i tehdy, když starší prohlížeč odmítne hlavní modul. */
(function () {
  var list = document.querySelector('#loading-debug ol');
  var errorBox = document.querySelector('#loading-debug p');
  var loading = document.querySelector('#loading');
  var current = null;
  var started = performance.now();

  function elapsed(ms) { return (ms / 1000).toFixed(2) + ' s'; }
  function closeCurrent(status) {
    if (!current) return;
    var ms = performance.now() - current.started;
    current.item.querySelector('span').textContent = ' — ' + elapsed(ms) + (status ? ' · ' + status : '');
    current = null;
  }
  function showError(message, stopped) {
    var lastStage = current ? current.label : 'před spuštěním inicializace';
    closeCurrent('CHYBA');
    if (!loading.parentNode) document.body.appendChild(loading);
    document.body.classList.add('loading');
    errorBox.hidden = false;
    errorBox.textContent = (stopped ? 'Inicializace se zastavila po ' : 'Zachycena chyba JavaScriptu po ') + elapsed(performance.now() - started) + '.\nPoslední krok: ' + lastStage + '.\n' + message;
  }

  window.__hopsandaDiagnostics = {
    stage: function (label, progress) {
      closeCurrent('hotovo');
      var item = document.createElement('li');
      item.appendChild(document.createTextNode(label));
      var time = document.createElement('span');
      item.appendChild(time);
      list.appendChild(item);
      current = { item: item, label: label, started: performance.now() };
      document.querySelector('#loading span').textContent = label;
      document.querySelector('#loading .bar i').style.transform = 'scaleX(' + progress + ')';
    },
    finish: function () {
      closeCurrent('hotovo');
      var total = document.createElement('li');
      total.appendChild(document.createTextNode('Celkem'));
      var time = document.createElement('span');
      time.textContent = ' — ' + elapsed(performance.now() - started);
      total.appendChild(time);
      list.appendChild(total);
    },
    fail: function (error) {
      var message = error && error.stack ? error.stack : error && error.message ? error.message : String(error);
      showError(message, true);
    }
  };

  window.addEventListener('error', function (event) {
    var error = event.error;
    var message = error && error.message ? error.message : event.message || 'Nepodařilo se načíst skript nebo modul.';
    if (event.filename) message += '\n' + event.filename + (event.lineno ? ':' + event.lineno : '');
    if (event.target && event.target.tagName === 'SCRIPT' && event.target.src) message += '\nSkript: ' + event.target.src;
    if (!error && (!event.filename || event.message === 'Script error.')) message += '\nChromium skryl detail výjimky; uvedený krok a skript pomohou určit, kde vznikla.';
    if (error && error.stack) message += '\n' + error.stack;
    showError(message, false);
  }, true);

  window.addEventListener('unhandledrejection', function (event) {
    var reason = event.reason;
    showError(reason && reason.stack ? reason.stack : String(reason), false);
  });
}());
