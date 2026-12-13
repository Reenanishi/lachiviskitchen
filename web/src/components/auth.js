import { h } from '../lib/dom.js';
import { get, post } from '../lib/api.js';
import { getState, setState } from '../lib/store.js';
import { toast } from '../lib/toast.js';
import { t } from '../lib/i18n.js';
import { field, openDialog, showFormError, withBusy } from './ui.js';

export async function refreshUserData() {
  const { user } = await get('/auth/me');
  setState({ user });
  if (user) {
    const { ids } = await get('/favorites');
    setState({ favorites: new Set(ids) });
  } else {
    setState({ favorites: new Set() });
  }
}

/** Shows the sign in / sign up dialog. Resolves true when the user ends up signed in. */
export function requireAuth(reason) {
  if (getState().user) return Promise.resolve(true);
  return new Promise((resolve) => {
    let mode = 'signin';
    const body = h('div');
    const { dialog } = openDialog(body, { label: 'Sign in' });
    let done = false;
    dialog.addEventListener('close', () => { if (!done) resolve(false); });

    const render = () => {
      const signup = mode === 'signup';
      const form = h('form', { novalidate: true },
        h('h2', {}, t(signup ? 'Create your account' : 'Welcome back')),
        reason ? h('p', { class: 'muted' }, reason) : null,
        signup ? field(t('Your name'), h('input', { name: 'name', autocomplete: 'name', required: true, maxLength: 60 })) : null,
        field(t('Email'), h('input', { name: 'email', type: 'email', autocomplete: 'email', required: true })),
        signup ? field(t('Phone (optional)'), h('input', { name: 'phone', type: 'tel', autocomplete: 'tel', maxLength: 25 })) : null,
        field(t(signup ? 'Password (8+ characters)' : 'Password'), h('input', { name: 'password', type: 'password', autocomplete: signup ? 'new-password' : 'current-password', required: true, minLength: 8, maxLength: 128 })),
        h('button', { class: 'btn btn-block', type: 'submit' }, t(signup ? 'Sign up' : 'Sign in')),
        h('p', { class: 'muted small' },
          t(signup ? 'Already have an account? ' : 'New here? '),
          h('a', { href: '#', onclick: (e) => { e.preventDefault(); mode = signup ? 'signin' : 'signup'; render(); } }, t(signup ? 'Sign in' : 'Create an account'))),
      );
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(form));
        const btn = form.querySelector('button[type=submit]');
        await withBusy(btn, async () => {
          try {
            await post(signup ? '/auth/signup' : '/auth/login', data);
            await refreshUserData();
            done = true;
            dialog.close();
            toast(signup ? t('Welcome! Your account is ready.') : t('Welcome back, {name}!', { name: getState().user.name.split(' ')[0] }), 'success');
            resolve(true);
          } catch (err) {
            showFormError(form, err);
          }
        });
      });
      body.replaceChildren(form);
      form.querySelector('input')?.focus();
    };
    render();
  });
}

export async function signOut() {
  await post('/auth/logout');
  await refreshUserData();
  toast(t('Signed out.'));
  if (location.hash.startsWith('#/account') || location.hash.startsWith('#/admin')) location.hash = '#/';
}
