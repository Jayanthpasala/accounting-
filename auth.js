(function() {
  const currentPath = window.location.pathname.split('/').pop().split('?')[0];
  const publicPages = ['login.html'];

  if (publicPages.includes(currentPath)) return;

  const userConfig = localStorage.getItem('current_user');
  if (!userConfig) {
    if (currentPath && currentPath !== 'login.html') {
      sessionStorage.setItem('redirect_after_login', currentPath);
    }
    window.location.href = 'login.html';
    return;
  }

  const user = JSON.parse(userConfig);
  const staffBlockedPages = ['settings.html', 'approvals.html', 'audit-log.html', 'export.html', 'analysis.html'];

  if (user.role === 'staff' && staffBlockedPages.includes(currentPath)) {
    alert('Security Rules: Staff accounts are not authorized to view this module. Redirecting to Dashboard.');
    window.location.href = 'dashboard.html';
    return;
  }

  window.CurrentUser = user;
})();
