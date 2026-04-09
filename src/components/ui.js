export function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

export function showToast(toastEl, toastMsgEl, msg, duration = 2500) {
  if (!toastEl || !toastMsgEl) return;
  toastMsgEl.textContent = msg;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), duration);
}
