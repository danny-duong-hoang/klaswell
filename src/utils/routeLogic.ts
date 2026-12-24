export type AppRoute = 'workspace' | 'dashboard' | 'admin';

export interface SitemapEntry {
  route: AppRoute;
  path: string;
  title: string;
  audience: string;
  description: string;
}

export const KLASWELL_SITEMAP: SitemapEntry[] = [
  {
    route: 'workspace',
    path: '/',
    title: 'Bảng dạy & Làm bài',
    audience: 'Tất cả người dùng',
    description:
      'Mở đề PDF/Ảnh/Bài đọc, tô màu, vẽ, ghi chú, phát Audio và dạy học trực tiếp.',
  },
  {
    route: 'workspace',
    path: '/?room=CODE',
    title: 'Phòng học Live',
    audience: 'Giáo viên & Học sinh',
    description:
      'Học sinh bấm link và nhập tên để vào làm bài trực tiếp cùng giáo viên.',
  },
  {
    route: 'dashboard',
    path: '/dashboard',
    title: 'Dashboard Giáo viên',
    audience: 'Giáo viên',
    description:
      'Theo dõi danh sách Lớp của tôi, sĩ số online, tiến độ nộp bài và vào lớp từ mọi thiết bị.',
  },
  {
    route: 'admin',
    path: '/admin',
    title: 'Cổng Quản trị (Admin)',
    audience: 'Quản trị viên hệ thống',
    description:
      'Duyệt/khóa tài khoản Giáo viên, cấu hình Mã mời, quản lý toàn bộ lớp Live và bảo mật.',
  },
];

export function resolveRouteFromLocation(
  pathname: string,
  search: string
): AppRoute {
  const cleanPath = pathname.replace(/\/+$/, '').toLowerCase();
  const viewParam = new URLSearchParams(search).get('view')?.toLowerCase();

  if (cleanPath === '/admin' || viewParam === 'admin') {
    return 'admin';
  }
  if (cleanPath === '/dashboard' || viewParam === 'dashboard') {
    return 'dashboard';
  }
  return 'workspace';
}

export function buildUrlForRoute(
  currentHref: string,
  route: AppRoute,
  activeRoomCode?: string | null
): string {
  const url = new URL(currentHref);
  url.searchParams.delete('view');

  if (route === 'admin') {
    url.pathname = '/admin';
    url.searchParams.delete('room');
    return url.toString();
  }

  if (route === 'dashboard') {
    url.pathname = '/dashboard';
    return url.toString();
  }

  url.pathname = '/';
  if (activeRoomCode) {
    url.searchParams.set('room', activeRoomCode);
  } else {
    url.searchParams.delete('room');
  }
  return url.toString();
}
