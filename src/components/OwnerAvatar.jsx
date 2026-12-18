import { useState } from 'react';

function getOwnerInitials(login) {
  const clean = (login || '').replace(/[^a-zA-Z0-9]/g, '');
  return (clean.slice(0, 2) || '?').toUpperCase();
}

export function OwnerAvatar({ avatarUrl, login, className = 'owner-avatar', loading }) {
  const [failedState, setFailedState] = useState({ url: avatarUrl, stage: 'direct' });
  const stage = !avatarUrl
    ? 'initials'
    : failedState.url === avatarUrl
      ? failedState.stage
      : 'direct';

  if (stage === 'initials') {
    return (
      <span
        className={`${className} avatar-fallback`}
        aria-hidden="true"
        title={login || undefined}
      >
        {getOwnerInitials(login)}
      </span>
    );
  }

  const src =
    stage === 'proxy'
      ? `./api/avatar?url=${encodeURIComponent(avatarUrl)}`
      : avatarUrl;

  return (
    <img
      className={className}
      src={src}
      alt={`${login} avatar`}
      loading={loading}
      onError={() => {
        setFailedState({
          url: avatarUrl,
          stage: stage === 'direct' ? 'proxy' : 'initials',
        });
      }}
    />
  );
}
