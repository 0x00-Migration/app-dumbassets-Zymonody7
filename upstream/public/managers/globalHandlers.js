import { ToastManager } from './toaster.js';

export class GlobalHandlers {
  constructor() {
    const toastContainer = document.getElementById('toast-container');
    this.toaster = new ToastManager(toastContainer);
    this.addGlobalHandlers();
  }

  addGlobalHandlers() {
    // Expose validateResponse globally to allow consistent validation of fetch responses across the application.
    globalThis.validateResponse = this.validateResponse.bind(this);
    // Expose toaster globally to provide a centralized mechanism for displaying toast notifications.
    globalThis.toaster = this.toaster;
    // Expose logError globally to enable consistent error logging and toast notifications throughout the application.
    globalThis.logError = this.logError.bind(this);
    // Expose getApiBaseUrl globally to provide a centralized way to retrieve the base API URL.
    globalThis.getApiBaseUrl = this.getApiBaseUrl.bind(this);
    // Expose in-page confirm dialog for Dopame OS (where native confirm() returns false).
    globalThis.showConfirmDialog = this.showConfirmDialog.bind(this);
  }

  showConfirmDialog(message, options = {}) {
    const dialog = document.getElementById('confirmDialog');
    const titleEl = document.getElementById('confirmDialogTitle');
    const messageEl = document.getElementById('confirmDialogMessage');
    const cancelBtn = document.getElementById('confirmDialogCancel');
    const okBtn = document.getElementById('confirmDialogOk');

    if (!dialog || !titleEl || !messageEl || !cancelBtn || !okBtn) {
      return Promise.resolve(false);
    }

    titleEl.textContent = options.title || 'Confirm Action';
    messageEl.textContent = message || 'Are you sure?';
    cancelBtn.textContent = options.cancelText || 'Cancel';
    okBtn.textContent = options.confirmText || 'Confirm';

    return new Promise((resolve) => {
      let settled = false;

      const cleanup = () => {
        cancelBtn.removeEventListener('click', onCancel);
        okBtn.removeEventListener('click', onConfirm);
        dialog.removeEventListener('click', onBackdropClick);
        document.removeEventListener('keydown', onKeyDown, true);
      };

      const finish = (result) => {
        if (settled) return;
        settled = true;
        cleanup();
        dialog.hidden = true;
        dialog.style.display = 'none';
        resolve(result);
      };

      const onCancel = () => finish(false);
      const onConfirm = () => finish(true);
      const onBackdropClick = (e) => {
        if (e.target === dialog) finish(false);
      };
      const onKeyDown = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          finish(false);
        }
      };

      cancelBtn.addEventListener('click', onCancel);
      okBtn.addEventListener('click', onConfirm);
      dialog.addEventListener('click', onBackdropClick);
      document.addEventListener('keydown', onKeyDown, true);

      dialog.hidden = false;
      dialog.style.display = 'flex';
      okBtn.focus();
    });
  }

  async validateResponse(response) { // Validate the response from fetch requests
    if (!response.ok) {
      try {
        if (response.status === 401) {
          // Dopame OS: a navigation to /login would drop the session cookie and
          // leave the window on a different document. Ask the PIN gate to show
          // its overlay in place instead (see public/pin-gate.js).
          if (typeof globalThis.__dumbassetsShowLock === 'function') {
            globalThis.__dumbassetsShowLock();
          }
          response.errorMessage = 'Authentication required.';
          return response;
        }

        const responseData = await response.json();
        const errorMessage = responseData?.error || responseData?.message || await response.text() || response.statusText;
        response.errorMessage = errorMessage;
      } catch (error) {
          response.errorMessage = `Error parsing response: ${error.message}`;
          console.error('Error parsing response:', error.message);
        }
    }
    return response;
  }

  logError(message, error, keepOpen = false, toastTimeout = 3000) {
      let messageWithError = '';
      if (message) messageWithError += message;
      if (error) messageWithError += ` ${error}`;

      console.error(messageWithError);
      this.toaster.show(messageWithError, 'error', keepOpen, toastTimeout);
  }

  getApiBaseUrl() {
        return window.location.origin + (window.appConfig?.basePath || '');
  }
}