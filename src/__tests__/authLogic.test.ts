import { describe, expect, it } from 'vitest';
import {
  getAccountStatusMeta,
  normalizeUsername,
  validateNewPassword,
  validateTeacherRegistration,
} from '../utils/authLogic';

describe('authLogic', () => {
  it('normalizes usernames cleanly', () => {
    expect(normalizeUsername('  Co_Mai.Anh-01  ')).toBe('co_mai.anh-01');
  });

  it('validates registration fields and rejects invalid usernames or short passwords', () => {
    expect(
      validateTeacherRegistration({
        username: 'ab',
        password: 'password123',
      })
    ).toContain('3–32 ký tự');

    expect(
      validateTeacherRegistration({
        username: 'co mai anh',
        password: 'password123',
      })
    ).toContain('3–32 ký tự');

    expect(
      validateTeacherRegistration({
        username: 'co_mai',
        password: '123',
      })
    ).toContain('ít nhất 6 ký tự');

    expect(
      validateTeacherRegistration({
        username: 'co_mai.01',
        password: 'secretpassword',
        displayName: 'Cô Mai',
      })
    ).toBeNull();
  });

  it('validates new passwords consistently', () => {
    expect(validateNewPassword('12345')).toContain('ít nhất 6 ký tự');
    expect(validateNewPassword('abcdef')).toBeNull();
  });

  it('maps account statuses to Vietnamese UI labels and tones', () => {
    expect(getAccountStatusMeta('active')).toMatchObject({
      label: 'Đang hoạt động',
      tone: 'success',
    });
    expect(getAccountStatusMeta('pending')).toMatchObject({
      label: 'Chờ Admin duyệt',
      tone: 'warning',
    });
    expect(getAccountStatusMeta('disabled')).toMatchObject({
      label: 'Đã tạm khóa',
      tone: 'danger',
    });
  });
});
