import React from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Lock, Shield, Users, Wifi } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { WelcomeSkeleton } from '../components/common/Skeleton';
import { MeshlyLogoMark } from '../components/common/MeshlyLogo';

export function Welcome() {
  const { user, setupInitialized, loading } = useAuth();
  const showSkeleton = loading && setupInitialized === null;

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen bg-[#050707] text-white flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-2xl bg-[#151C1B] border border-[#394947] rounded-2xl shadow-2xl p-6 sm:p-10 animate-fade-in">
        <div className="flex items-center gap-3 mb-6">
          <MeshlyLogoMark className="w-12 h-12 shrink-0" />
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Meshly</h1>
            <p className="text-sm text-[#A7B5B3]">
              Bring what matters together.
            </p>
          </div>
        </div>

        {showSkeleton ? (
          <WelcomeSkeleton />
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8">
              <div className="p-4 rounded-xl bg-[#263F3D] border border-[#394947]">
                <Wifi className="w-5 h-5 text-[#268D88] mb-2" />
                <h2 className="font-semibold text-sm">Offline Wi-Fi / Hotspot</h2>
                <p className="text-xs text-[#A7B5B3] mt-1">
                  Works locally without internet or cloud servers.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#263F3D] border border-[#394947]">
                <Users className="w-5 h-5 text-[#268D88] mb-2" />
                <h2 className="font-semibold text-sm">Private 15-Friend Circle</h2>
                <p className="text-xs text-[#A7B5B3] mt-1">
                  Invite-code access with host admin approval.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#263F3D] border border-[#394947]">
                <Lock className="w-5 h-5 text-[#268D88] mb-2" />
                <h2 className="font-semibold text-sm">Encrypted Storage</h2>
                <p className="text-xs text-[#A7B5B3] mt-1">
                  AES-256-GCM authenticated encryption at rest in SQLite.
                </p>
              </div>
            </div>

            {setupInitialized === false && (
              <div className="mb-6 p-4 rounded-xl bg-[#197278]/10 border border-[#268D88]/30 flex items-start gap-3">
                <Shield className="w-5 h-5 text-[#268D88] shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold text-[#268D88]">
                    Initial Host Setup Required
                  </p>
                  <p className="text-[#A7B5B3] mt-0.5">
                    No accounts exist yet. The very first account registered becomes the{' '}
                    <strong>Host Admin</strong> who can create the private circle and approve friends.
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                to="/register"
                className="flex-1 py-3 px-5 rounded-xl bg-[#197278] hover:bg-[#268D88] text-white font-semibold text-center transition shadow-md shadow-[#197278]/20 active:scale-[0.99]"
              >
                {setupInitialized === false ? 'Create Host Admin Account' : 'Create Account'}
              </Link>
              <Link
                to="/login"
                className="flex-1 py-3 px-5 rounded-xl bg-[#263F3D] hover:bg-[#394947] text-white font-semibold text-center transition border border-[#394947] active:scale-[0.99]"
              >
                Log In
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

