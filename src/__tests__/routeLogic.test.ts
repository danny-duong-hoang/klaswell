import { describe, expect, it } from 'vitest';
import {
  KLASWELL_SITEMAP,
  buildUrlForRoute,
  resolveRouteFromLocation,
} from '../utils/routeLogic';

describe('routeLogic', () => {
  it('resolves /, /dashboard, and /admin routes including trailing slashes and view param', () => {
    expect(resolveRouteFromLocation('/', '')).toBe('workspace');
    expect(resolveRouteFromLocation('/', '?room=AB12CD')).toBe('workspace');
    expect(resolveRouteFromLocation('/dashboard', '')).toBe('dashboard');
    expect(resolveRouteFromLocation('/dashboard/', '')).toBe('dashboard');
    expect(resolveRouteFromLocation('/', '?view=dashboard')).toBe('dashboard');
    expect(resolveRouteFromLocation('/admin', '')).toBe('admin');
    expect(resolveRouteFromLocation('/admin/', '')).toBe('admin');
    expect(resolveRouteFromLocation('/', '?view=admin')).toBe('admin');
  });

  it('builds clean URLs for each route while preserving active room on workspace', () => {
    expect(
      buildUrlForRoute('https://klaswell.vercel.app/?room=KW7M4P', 'admin')
    ).toBe('https://klaswell.vercel.app/admin');

    expect(
      buildUrlForRoute('https://klaswell.vercel.app/?view=admin', 'dashboard')
    ).toBe('https://klaswell.vercel.app/dashboard');

    expect(
      buildUrlForRoute(
        'https://klaswell.vercel.app/admin',
        'workspace',
        'KW7M4P'
      )
    ).toBe('https://klaswell.vercel.app/?room=KW7M4P');

    expect(
      buildUrlForRoute('https://klaswell.vercel.app/dashboard', 'workspace')
    ).toBe('https://klaswell.vercel.app/');
  });

  it('defines all core routes in KLASWELL_SITEMAP', () => {
    const paths = KLASWELL_SITEMAP.map((item) => item.path);
    expect(paths).toEqual(['/', '/?room=CODE', '/dashboard', '/admin']);
  });
});
