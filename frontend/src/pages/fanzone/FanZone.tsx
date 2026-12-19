import { useRouteLoaderData } from 'react-router';
import type { Result } from '../../util/result';
import type { User } from './model';
import { fanZoneApi } from './api';
import FanZoneDashboard from './FanZoneDashboard';

export default function FanZone() {
  const current = useRouteLoaderData('root') as
    | Result<User, { message: string }>
    | undefined;
  if (!current?.isOk) return <p>Please log in to play FanZone.</p>;
  return <FanZoneDashboard api={fanZoneApi} user={current.value} />;
}
