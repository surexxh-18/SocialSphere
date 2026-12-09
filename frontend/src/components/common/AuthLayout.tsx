import React from 'react';
import { Link } from 'react-router-dom';
import { MeshlyLogoMark } from './MeshlyLogo';

export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="meshly-auth-page">
      <div className="meshly-auth-wrap animate-fade-in motion-reduce:animate-none">
        <Link to="/" className="meshly-auth-brand" aria-label="Meshly home">
          <MeshlyLogoMark className="meshly-brand-mark" />
          <span>
            <strong>Meshly</strong>
            <small>Bring what matters together.</small>
          </span>
        </Link>
        <section className="meshly-auth-card">{children}</section>
      </div>
    </main>
  );
}
