import type { AccountStatus } from '../types';

export const USERNAME_REGEX = /^[a-z0-9_.-]{3,32}$/;

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

export function validateTeacherRegistration(params: {
  username: string;
  password: string;
  displayName?: string;
}): string | null {
  const username = normalizeUsername(params.username);
  if (!USERNAME_REGEX.test(username)) {
    return 'Tên đăng nhập dài 3–32 ký tự, chỉ gồm chữ thường, số, dấu chấm (.), gạch dưới (_) hoặc gạch ngang (-).';
  }
  if (!params.password || params.password.length < 6) {
    return 'Mật khẩu phải có ít nhất 6 ký tự.';
  }
  if (params.password.length > 128) {
    return 'Mật khẩu tối đa 128 ký tự.';
  }
  const display = (params.displayName ?? '').trim();
  if (display.length > 60) {
    return 'Tên hiển thị tối đa 60 ký tự.';
  }
  return null;
}

export function validateNewPassword(password: string): string | null {
  if (!password || password.length < 6) {
    return 'Mật khẩu mới phải có ít nhất 6 ký tự.';
  }
  if (password.length > 128) {
    return 'Mật khẩu tối đa 128 ký tự.';
  }
  return null;
}

export function getAccountStatusMeta(status: AccountStatus): {
  label: string;
  description: string;
  tone: 'success' | 'warning' | 'danger';
} {
  switch (status) {
    case 'active':
      return {
        label: 'Đang hoạt động',
        description: 'Bạn có đầy đủ quyền tạo Phòng học Live và đồng bộ lớp.',
        tone: 'success',
      };
    case 'pending':
      return {
        label: 'Chờ Admin duyệt',
        description:
          'Tài khoản đã tạo thành công nhưng cần Admin duyệt (hoặc nhập Mã mời) mới mở quyền tạo lớp Live.',
        tone: 'warning',
      };
    case 'disabled':
      return {
        label: 'Đã tạm khóa',
        description:
          'Tài khoản này đang bị Admin khóa quyền tạo lớp Live. Liên hệ Admin để mở lại.',
        tone: 'danger',
      };
  }
}
