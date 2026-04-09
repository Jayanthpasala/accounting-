/**
 * BI + Accounting Control — Alerts UI Binder
 */

(function() {
  'use strict';

  const alertsList = document.getElementById('alertsList');
  const emptyState = document.getElementById('emptyState');
  const markReadBtn = document.getElementById('markReadBtn');

  function init() {
    render();
    markReadBtn.addEventListener('click', () => {
      window.AlertEngine.dismissAll();
      render();
    });
  }

  function render() {
    // Clear old list
    const cards = alertsList.querySelectorAll('.alert-card');
    cards.forEach(c => c.remove());

    const active = window.AlertEngine.scan();

    if (active.length > 0) {
      emptyState.classList.remove('active');
    } else {
      emptyState.classList.add('active');
    }

    active.forEach(a => {
      const card = document.createElement('div');
      card.className = `alert-card type-${a.type}`;
      
      let iconSvg = '';
      if (a.type === 'spike') {
        iconSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>`;
      } else if (a.type === 'anomaly') {
        iconSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
      } else if (a.type === 'leak') {
        iconSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v6"/><path d="M5 10v4a7 7 0 0 0 14 0v-4"/><path d="M8 10h8"/><path d="M12 22v-2"/></svg>`;
      } else {
        iconSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12h4l2-9 5 18 2-9h5"/></svg>`;
      }

      card.innerHTML = `
        <div class="alert-icon">${iconSvg}</div>
        <div class="alert-content">
          <div class="alert-title">${a.title}</div>
          <div class="alert-desc">${a.desc}</div>
          <div class="alert-time">${a.time}</div>
        </div>
        <div class="alert-actions">
          <button class="dismiss-btn" data-id="${a.id}" aria-label="Dismiss Alert">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
      `;

      card.querySelector('.dismiss-btn').addEventListener('click', (e) => {
        window.AlertEngine.dismiss(a.id);
        card.style.opacity = '0';
        card.style.transform = 'translateY(-10px)';
        setTimeout(() => render(), 300);
      });

      alertsList.appendChild(card);
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
