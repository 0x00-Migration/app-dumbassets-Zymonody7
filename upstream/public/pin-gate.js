// Dopame OS PIN gate.
//
// The runtime keeps one document per window: a top-level navigation starts a
// fresh cookie jar, so the session cookie set by /verify-pin is dropped as soon
// as the browser goes to another URL. Sign-in therefore stays inside this
// document: the dashboard shell is served for / with this overlay, and the app
// only initializes after /verify-pin succeeds.
//
// The state is read from /api/auth-status (an API call, which reaches the
// backend) rather than from config.js: files under public/ are served as local
// package files by the runtime, so the server-generated config.js is shadowed.

(() => {
    // script.js checks this before wiring the dashboard.
    window.__dumbassetsLocked = false;

    function setup() {
        const overlay = document.getElementById('loginOverlay');
        const form = document.getElementById('pinForm');
        if (!overlay || !form) return;

        const container = form.querySelector('.pin-input-container');
        const errorDisplay = form.querySelector('.pin-error');
        const inputs = [];
        let submitting = false;
        let unlocked = false;

        const showError = (message) => {
            errorDisplay.textContent = message;
            errorDisplay.setAttribute('aria-hidden', 'false');
        };

        const clearError = () => {
            errorDisplay.setAttribute('aria-hidden', 'true');
        };

        const unlock = () => {
            if (unlocked) return;
            unlocked = true;
            window.__dumbassetsLocked = false;
            overlay.hidden = true;
            document.body.classList.remove('locked');
            // script.js stores initialize() here while locked.
            if (typeof window.__dumbassetsStart === 'function') {
                const start = window.__dumbassetsStart;
                window.__dumbassetsStart = null;
                start();
            }
        };

        const lock = () => {
            if (unlocked) return;
            window.__dumbassetsLocked = true;
            document.body.classList.add('locked');
            overlay.hidden = false;
            const first = inputs[0];
            if (first) first.focus();
        };

        // Lets globalHandlers.js ask for the PIN again instead of navigating.
        window.__dumbassetsShowLock = () => {
            unlocked = false;
            if (inputs.length === 0) {
                fetch('pin-length', { credentials: 'same-origin' })
                    .then((response) => (response.ok ? response.json() : { length: 4 }))
                    .catch(() => ({ length: 4 }))
                    .then((pin) => buildInputs(Number(pin.length) || 4));
                return;
            }
            inputs.forEach((input) => {
                input.value = '';
                input.classList.remove('has-value');
                input.disabled = false;
            });
            clearError();
            lock();
        };

        const submitPin = async () => {
            const pin = inputs.map((input) => input.value).join('');
            if (submitting || pin.length !== inputs.length) return;
            submitting = true;
            clearError();

            try {
                const response = await fetch('verify-pin', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ pin }),
                    credentials: 'same-origin'
                });
                const data = await response.json().catch(() => ({}));

                if (response.ok && data.ok) {
                    unlock();
                    return;
                }

                if (response.status === 429) {
                    showError(data.error || 'Too many attempts. Please try again later.');
                    inputs.forEach((input) => {
                        input.value = '';
                        input.classList.remove('has-value');
                        input.disabled = true;
                    });
                } else {
                    const left = Number(data.attemptsLeft);
                    showError(left > 0
                        ? `Incorrect PIN. ${left} attempts remaining.`
                        : 'Incorrect PIN. Please try again.');
                    inputs.forEach((input) => {
                        input.value = '';
                        input.classList.remove('has-value');
                    });
                    if (inputs[0]) inputs[0].focus();
                }
            } catch (error) {
                console.error('PIN check failed:', error);
                showError('An error occurred. Please try again.');
            } finally {
                submitting = false;
            }
        };

        const buildInputs = (length) => {
            container.textContent = '';
            inputs.length = 0;
            for (let i = 0; i < length; i++) {
                const input = document.createElement('input');
                input.type = 'password';
                input.maxLength = 1;
                input.className = 'pin-input';
                input.setAttribute('inputmode', 'numeric');
                input.pattern = '[0-9]*';
                input.setAttribute('autocomplete', 'off');
                input.setAttribute('aria-label', `PIN digit ${i + 1}`);
                container.appendChild(input);
                inputs.push(input);
            }

            inputs.forEach((input, index) => {
                input.addEventListener('input', () => {
                    input.value = input.value.replace(/[^0-9]/g, '');
                    if (input.value) {
                        input.classList.add('has-value');
                        if (index < inputs.length - 1) {
                            inputs[index + 1].focus();
                        } else {
                            submitPin();
                        }
                    } else {
                        input.classList.remove('has-value');
                    }
                });

                input.addEventListener('keydown', (event) => {
                    if (event.key === 'Backspace' && !input.value && index > 0) {
                        inputs[index - 1].focus();
                    }
                });

                input.addEventListener('paste', (event) => {
                    event.preventDefault();
                    const numbers = (event.clipboardData.getData('text') || '').match(/\d/g);
                    if (!numbers) return;
                    numbers.forEach((number, offset) => {
                        const target = inputs[index + offset];
                        if (!target) return;
                        target.value = number;
                        target.classList.add('has-value');
                    });
                    const next = inputs[Math.min(index + numbers.length, inputs.length - 1)];
                    if (next) next.focus();
                    if (inputs.every((item) => item.value)) submitPin();
                });
            });

            lock();
        };

        form.addEventListener('submit', (event) => {
            event.preventDefault();
            submitPin();
        });

        // Hold the dashboard until the auth check comes back; the overlay only
        // appears if the session really is unauthenticated (no flicker when the
        // server has PIN protection off).
        window.__dumbassetsLocked = true;
        Promise.all([
            fetch('api/auth-status', { credentials: 'same-origin' })
                .then((response) => (response.ok ? response.json() : { authenticated: false }))
                .catch(() => ({ authenticated: false })),
            fetch('pin-length', { credentials: 'same-origin' })
                .then((response) => (response.ok ? response.json() : { length: 4 }))
                .catch(() => ({ length: 4 }))
        ]).then(([auth, pin]) => {
            if (auth.authenticated) {
                unlock();
                return;
            }
            buildInputs(Number(pin.length) || 4);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', setup);
    } else {
        setup();
    }
})();
