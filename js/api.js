/**
 * PyBI Studio – FastAPI REST API Client (js/api.js)
 * Connects frontend to the FastAPI / Python backend with client-side fallback.
 * No emojis used.
 */

const PyBI_API = (function() {
    'use strict';

    let backendAvailable = null;

    async function checkBackend() {
        if (backendAvailable !== null) return backendAvailable;
        try {
            const res = await fetch('/api/health', { signal: AbortSignal.timeout(2000) });
            backendAvailable = res.ok;
        } catch (e) {
            backendAvailable = false;
        }
        return backendAvailable;
    }

    // Auto-check on load
    window.addEventListener('DOMContentLoaded', checkBackend);

    return {
        isAvailable: checkBackend,

        // File upload (CSV, Excel, SQLite, JSON)
        async uploadFile(file, table) {
            if (await checkBackend()) {
                const formData = new FormData();
                formData.append('file', file);
                const url = table ? `/api/upload?table=${encodeURIComponent(table)}` : '/api/upload';
                const res = await fetch(url, {
                    method: 'POST',
                    body: formData
                });
                if (res.ok) return await res.json();
                const err = await res.json().catch(() => ({}));
                throw new Error(err.detail || err.error || 'Upload failed');
            }
            return null; // Fallback to client parsing
        },

        // Data Profiling
        async getProfile(data, columns, types) {
            if (await checkBackend()) {
                const res = await fetch('/api/profile', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ data, columns, types })
                });
                if (res.ok) return await res.json();
            }
            return null;
        },

        // Data Cleaning
        async cleanData(data, columns, operations) {
            if (await checkBackend()) {
                const res = await fetch('/api/clean', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ data, operations })
                });
                if (res.ok) return await res.json();
                const err = await res.json().catch(() => ({}));
                throw new Error(err.detail || err.error || 'Cleaning operation failed');
            }
            return null;
        },

        // Machine Learning: Train
        async trainML(config) {
            if (await checkBackend()) {
                const res = await fetch('/api/ml/train', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(config)
                });
                if (res.ok) return await res.json();
                const err = await res.json().catch(() => ({}));
                throw new Error(err.detail || err.error || 'Model training failed');
            }
            return null;
        },

        // Machine Learning: Compare
        async compareML(config) {
            if (await checkBackend()) {
                const res = await fetch('/api/ml/compare', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(config)
                });
                if (res.ok) return await res.json();
                const err = await res.json().catch(() => ({}));
                throw new Error(err.detail || err.error || 'Model comparison failed');
            }
            return null;
        },

        // Machine Learning: Cluster
        async clusterML(config) {
            if (await checkBackend()) {
                const res = await fetch('/api/ml/cluster', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(config)
                });
                if (res.ok) return await res.json();
                const err = await res.json().catch(() => ({}));
                throw new Error(err.detail || err.error || 'Clustering failed');
            }
            return null;
        },

        // SQLite Query
        async sqliteQuery(query, database = '') {
            if (await checkBackend()) {
                const res = await fetch('/api/sqlite/query', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ query, database })
                });
                if (res.ok) return await res.json();
                const err = await res.json().catch(() => ({}));
                throw new Error(err.detail || 'Query failed');
            }
            return null;
        },

        // Export data (CSV, JSON, SQLite)
        async exportData(data, format = 'csv', filename = 'pybi_export') {
            if (await checkBackend()) {
                const res = await fetch('/api/export', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ data, format, filename })
                });
                if (res.ok) {
                    const blob = await res.blob();
                    const ext = format === 'json' ? 'json' : format === 'sqlite' ? 'db' : 'csv';
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${filename}.${ext}`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    window.URL.revokeObjectURL(url);
                    return true;
                }
            }
            return false;
        },

        // Settings
        async getSettings() {
            if (await checkBackend()) {
                const res = await fetch('/api/settings');
                if (res.ok) return await res.json();
            }
            return null;
        },

        async saveSettings(settings) {
            if (await checkBackend()) {
                await fetch('/api/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(settings)
                });
            }
        }
    };
})();
