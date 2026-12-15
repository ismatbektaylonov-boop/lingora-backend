import { hashPassword, PasswordService } from './password.service.js';

describe('PasswordService', () => {
  it('uses salted Argon2id hashes and preserves Unicode and whitespace', async () => {
    const password = '  유니코드 passphrase and spaces  ';
    const [first, second] = await Promise.all([
      hashPassword(password),
      hashPassword(password),
    ]);
    expect(first).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(first).not.toBe(second);

    const passwords = new PasswordService();
    await passwords.onModuleInit();
    await expect(passwords.verify(password, first)).resolves.toBe(true);
    await expect(passwords.verify(password.trim(), first)).resolves.toBe(false);
    await expect(passwords.verify(password)).resolves.toBe(false);
    await expect(passwords.verify(password, 'invalid-hash')).resolves.toBe(
      false,
    );
  });
});
