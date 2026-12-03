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
import {
  consumeLoginTransaction,
  consumeReturnPath,
  countLoginRestart,
  countRecentLogins,
  createCodeChallenge,
  createLoginTransaction,
  resetLoginRestarts,
  resetRecentLogins,
  saveLoginTransaction,
  saveReturnPath,
  sha256Hex,
} from './login-transaction';

class MemoryStorage implements Storage {
  private items = new Map<string, string>();

  public get length(): number {
    return this.items.size;
  }

  public clear() {
    this.items.clear();
  }

  public getItem(key: string): string {
    return this.items.has(key) ? this.items.get(key) : null;
  }

  public key(index: number): string {
    return Array.from(this.items.keys())[index] ?? null;
  }

  public removeItem(key: string) {
    this.items.delete(key);
  }

  public setItem(key: string, value: string) {
    this.items.set(key, String(value));
  }
}

describe('login transaction', () => {
  it('should create an unguessable state and verifier', () => {
    const first = createLoginTransaction('/w/ORG/PRJ');
    const second = createLoginTransaction('/w/ORG/PRJ');

    expect(first.state).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(first.verifier).toMatch(/^[A-Za-z0-9_-]{64}$/);
    expect(first.state).not.toEqual(second.state);
    expect(first.verifier).not.toEqual(second.verifier);
    expect(first.returnPath).toEqual('/w/ORG/PRJ');
    expect(createLoginTransaction(null).returnPath).toEqual('/');
  });

  it('should compute the S256 challenge of the verifier', async () => {
    // the example of RFC 7636, appendix B
    expect(await createCodeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toEqual(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'
    );
  });

  it('should compute a hex digest', async () => {
    expect(await sha256Hex('abc')).toEqual('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('should hand the transaction over only once', () => {
    const storage = new MemoryStorage();
    const transaction = createLoginTransaction('/somewhere');
    saveLoginTransaction(transaction, storage);

    expect(consumeLoginTransaction(storage)).toEqual(transaction);
    expect(consumeLoginTransaction(storage)).toBeNull();
    expect(storage.length).toEqual(0);
  });

  it('should keep the transactions of two tabs apart', () => {
    const firstTab = new MemoryStorage();
    const secondTab = new MemoryStorage();
    saveLoginTransaction(createLoginTransaction('/first'), firstTab);
    saveLoginTransaction(createLoginTransaction('/second'), secondTab);

    expect(consumeLoginTransaction(secondTab).returnPath).toEqual('/second');
    expect(consumeLoginTransaction(firstTab).returnPath).toEqual('/first');
  });

  it('should ignore and remove a value that is not a transaction', () => {
    const storage = new MemoryStorage();
    storage.setItem('auth_login_transaction', '{"state":""}');
    expect(consumeLoginTransaction(storage)).toBeNull();
    expect(storage.length).toEqual(0);

    storage.setItem('auth_login_transaction', 'not json');
    expect(consumeLoginTransaction(storage)).toBeNull();
    expect(storage.length).toEqual(0);
  });

  it('should count restarted logins until reset', () => {
    const storage = new MemoryStorage();
    expect(countLoginRestart(storage)).toEqual(1);
    expect(countLoginRestart(storage)).toEqual(2);
    resetLoginRestarts(storage);
    expect(countLoginRestart(storage)).toEqual(1);
  });

  it('should tell when the transaction cannot be stored', () => {
    const broken = new MemoryStorage();
    broken.setItem = () => {
      throw new Error('denied');
    };

    expect(saveLoginTransaction(createLoginTransaction('/'), broken)).toBeFalse();
    expect(saveLoginTransaction(createLoginTransaction('/'), null)).toBeFalse();
    expect(saveLoginTransaction(createLoginTransaction('/'), new MemoryStorage())).toBeTrue();
  });

  it('should count the logins of the last minute', () => {
    const storage = new MemoryStorage();
    const start = 1_000_000;

    expect(countRecentLogins(start, storage)).toEqual(1);
    expect(countRecentLogins(start + 10_000, storage)).toEqual(2);
    expect(countRecentLogins(start + 20_000, storage)).toEqual(3);
    // the first two are older than a minute by now
    expect(countRecentLogins(start + 75_000, storage)).toEqual(2);

    resetRecentLogins(storage);
    expect(countRecentLogins(start + 80_000, storage)).toEqual(1);
  });

  it('should hand the return path over only once', () => {
    const storage = new MemoryStorage();
    saveReturnPath('/w/ORG/PRJ/view/table', storage);
    expect(consumeReturnPath(storage)).toEqual('/w/ORG/PRJ/view/table');
    expect(consumeReturnPath(storage)).toEqual('/');
  });
});
