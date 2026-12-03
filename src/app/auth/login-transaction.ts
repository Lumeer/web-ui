/*
 * Lumeer: Modern Data Definition and Processing Platform
 *
 * Copyright (C) since 2017 Lumeer.io, s.r.o. and/or its affiliates.
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */
/**
 * What one login attempt of this tab needs to remember between the redirect to the identity provider and the
 * callback: the state to recognise our own redirect, the PKCE verifier and the path to return to.
 * It lives in the session storage, so every tab has its own, and it is used once.
 */
export interface LoginTransaction {
  state: string;
  verifier: string;
  returnPath: string;
}

const TRANSACTION_KEY = 'auth_login_transaction';
const ATTEMPTS_KEY = 'auth_login_attempts';
const RETURN_PATH_KEY = 'auth_return_path';
const RECENT_LOGINS_KEY = 'auth_recent_logins';

export function createLoginTransaction(returnPath: string): LoginTransaction {
  return {state: randomToken(32), verifier: randomToken(48), returnPath: returnPath || '/'};
}

/**
 * @return the PKCE challenge of the verifier: BASE64URL(SHA-256(verifier)).
 */
export async function createCodeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * @return whether the transaction was stored. Without it the callback could not tell its own redirect.
 */
export function saveLoginTransaction(transaction: LoginTransaction, storage: Storage = safeSessionStorage()): boolean {
  try {
    storage.setItem(TRANSACTION_KEY, JSON.stringify(transaction));
    return storage.getItem(TRANSACTION_KEY) !== null;
  } catch (e) {
    return false;
  }
}

/**
 * Reads the transaction and removes it, whatever it contains: it never serves a second callback.
 */
export function consumeLoginTransaction(storage: Storage = safeSessionStorage()): LoginTransaction {
  const stored = storage?.getItem(TRANSACTION_KEY);
  storage?.removeItem(TRANSACTION_KEY);
  if (!stored) {
    return null;
  }
  try {
    const transaction = JSON.parse(stored);
    if (isNonEmptyString(transaction?.state) && isNonEmptyString(transaction?.verifier)) {
      return {
        state: transaction.state,
        verifier: transaction.verifier,
        returnPath: isNonEmptyString(transaction.returnPath) ? transaction.returnPath : '/',
      };
    }
  } catch (e) {
    // not ours
  }
  return null;
}

/**
 * Counts the logins restarted on their own (without the user), so that a failing callback cannot loop.
 */
export function countLoginRestart(storage: Storage = safeSessionStorage()): number {
  const attempts = (Number(storage?.getItem(ATTEMPTS_KEY)) || 0) + 1;
  storage?.setItem(ATTEMPTS_KEY, String(attempts));
  return attempts;
}

export function resetLoginRestarts(storage: Storage = safeSessionStorage()) {
  storage?.removeItem(ATTEMPTS_KEY);
}

/**
 * Notes a login started now.
 *
 * @return the number of logins started within the last minute, this one included.
 */
export function countRecentLogins(now = Date.now(), storage: Storage = safeSessionStorage()): number {
  let recent: number[] = [];
  try {
    const stored = JSON.parse(storage?.getItem(RECENT_LOGINS_KEY) || '[]');
    recent = Array.isArray(stored) ? stored.filter(time => typeof time === 'number' && now - time < 60 * 1000) : [];
  } catch (e) {
    // starts counting again
  }
  recent.push(now);
  storage?.setItem(RECENT_LOGINS_KEY, JSON.stringify(recent));
  return recent.length;
}

export function resetRecentLogins(storage: Storage = safeSessionStorage()) {
  storage?.removeItem(RECENT_LOGINS_KEY);
}

export function saveReturnPath(path: string, storage: Storage = safeSessionStorage()) {
  storage?.setItem(RETURN_PATH_KEY, path);
}

export function consumeReturnPath(storage: Storage = safeSessionStorage()): string {
  const path = storage?.getItem(RETURN_PATH_KEY);
  storage?.removeItem(RETURN_PATH_KEY);
  return path || '/';
}

function isNonEmptyString(value: any): boolean {
  return typeof value === 'string' && value.length > 0;
}

function randomToken(bytes: number): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach(byte => (binary += String.fromCharCode(byte)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// the storage is not accessible in some embedded contexts
function safeSessionStorage(): Storage {
  try {
    return window.sessionStorage;
  } catch (e) {
    return null;
  }
}
