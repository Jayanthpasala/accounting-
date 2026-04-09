import { FirebaseService } from './firebase.js';

(function () {
  const currentPath = window.location.pathname.split('/').pop().split('?')[0];
  const publicPages = ['login.html'];
  if (publicPages.includes(currentPath)) return;

  const staffBlockedPages = [
    'settings.html',
    'approvals.html',
    'audit-log.html',
    'export.html',
    'analysis.html'
  ];

  function redirectToLogin() {
    if (currentPath && currentPath !== 'login.html') {
      sessionStorage.setItem('redirect_after_login', currentPath);
    }
    window.location.href = 'login.html';
  }

  FirebaseService.onAuthStateChanged(async (user) => {
    if (!user) {
      redirectToLogin();
      return;
    }

    try {
      const profile = await FirebaseService.getUserProfile(user.uid);
      const resolved = {
        uid: user.uid,
        email: user.email || '',
        username: profile?.username || user.email || 'Authenticated User',
        role: profile?.role || 'staff'
      };

      if (resolved.role === 'staff' && staffBlockedPages.includes(currentPath)) {
        alert('Security Rules: Staff accounts are not authorized to view this module. Redirecting to Dashboard.');
        window.location.href = 'dashboard.html';
        return;
      }

      window.CurrentUser = resolved;
      localStorage.setItem('current_user', JSON.stringify(resolved));
    } catch (error) {
      console.error('Auth profile resolution failed:', error);
      redirectToLogin();
    }
  });
})();
