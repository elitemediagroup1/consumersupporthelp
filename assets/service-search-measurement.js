(function () {
  'use strict';
  document.addEventListener('click', function (event) {
    const link = event.target.closest?.('a[href^="tel:"]');
    if (!link || typeof window.gtag !== 'function') return;
    const vertical = location.pathname.split('/').filter(Boolean)[0];
    window.gtag('event', 'service_call_click', {
      service_vertical: vertical,
      landing_path: location.pathname,
      call_position: link.closest('[data-service-call]')?.dataset.serviceCall || 'inline',
    });
  });
})();
