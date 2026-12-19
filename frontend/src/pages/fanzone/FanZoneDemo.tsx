import { useMemo, useState } from 'react';
import FanZoneDashboard from './FanZoneDashboard';
import { createDemoStore, demoUsers } from './demo';

// Optional local preview. Do not register this route in production.
export default function FanZoneDemo() {
  const [store] = useState(createDemoStore);
  const [username, setUsername] = useState(demoUsers[1].username);
  const user = demoUsers.find((u) => u.username === username) ?? demoUsers[1];
  const api = useMemo(() => store.apiFor(user), [store, user]);
  if (!import.meta.env.DEV)
    return <p>Preview is available only in development.</p>;
  return (
    <>
      <label
        style={{ display: 'block', margin: '0 auto 12px', maxWidth: 1440 }}
      >
        Local demo account:{' '}
        <select
          value={username}
          onChange={(event) => setUsername(event.target.value)}
        >
          {demoUsers.map((u) => (
            <option key={u.username} value={u.username}>
              {u.fullname}
            </option>
          ))}
        </select>
      </label>
      <FanZoneDashboard key={user.username} api={api} user={user} demo />
    </>
  );
}
