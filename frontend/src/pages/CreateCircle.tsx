import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, PlusCircle } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { useAuth } from '../context/AuthContext';
import { api, ApiClientError } from '../services/api';

export function CreateCircle() {
  const { refreshMe } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await api.createCircle({
        name: name.trim(),
        description: description.trim() || undefined,
      });
      await refreshMe();
      navigate('/dashboard');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Failed to create circle.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-lg w-full mx-auto px-4 py-8 animate-fade-in">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-cc-green mb-4"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
        </Link>

        <div className="bg-white dark:bg-cc-darkPanel border border-gray-200 dark:border-cc-darkBorder rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-2.5 mb-5">
            <div className="w-10 h-10 rounded-xl bg-cc-green/15 text-cc-green flex items-center justify-center">
              <PlusCircle className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Create Private Circle</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Maximum 15 approved members including you
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">
                Circle Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={50}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Weekend Squad"
                className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-cc-darkElevated border border-gray-200 dark:border-cc-darkBorder focus:outline-none focus:ring-2 focus:ring-cc-green text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">
                Description (Optional)
              </label>
              <textarea
                rows={3}
                maxLength={200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this circle for?"
                className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-cc-darkElevated border border-gray-200 dark:border-cc-darkBorder focus:outline-none focus:ring-2 focus:ring-cc-green text-sm resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-cc-green hover:bg-cc-greenBright disabled:opacity-50 text-white font-semibold text-sm transition"
            >
              {submitting ? 'Creating Circle...' : 'Create Circle & Generate Invite Code'}
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}

