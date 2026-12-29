import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  LayoutGrid,
  List,
  LogOut,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import ColorBends from './components/ColorBends';
import ReflectiveCard from './components/ReflectiveCard';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  ProjectCard,
  ProjectListRow,
  formatHostname,
  formatStatusLabel,
} from './components/ProjectCard';
import { ProjectFormDrawer } from './components/ProjectFormDrawer';
import { SAMPLE_PROJECTS } from './data/samples';
import { auth, googleProvider } from './lib/firebase';
import {
  createProject,
  recordProjectStatus,
  removeProject,
  seedSampleProjectsOnce,
  subscribeUserProjects,
  toggleProjectPinned,
  updateProjectDetails,
} from './services/projectsService';
import { checkBatchEndpointStatus, checkEndpointStatus } from './services/statusService';
import { PROJECT_CATEGORIES, ProjectCategory, ProjectFormInput, ProjectRecord } from './types/project';

const COLOR_BENDS_PALETTE = ['#ff5c7a', '#8a5cff', '#00ffd1'];

function buildGuestPreviewProjects(): ProjectRecord[] {
  return SAMPLE_PROJECTS.map((item, idx) => ({
    ...item,
    id: `preview_${idx}`,
    ownerId: 'preview',
  }));
}

function getStatusDotColor(status: ProjectRecord['lastStatus']): string {
  switch (status) {
    case 'online':
      return '#22c55e';
    case 'degraded':
      return '#f59e0b';
    case 'offline':
      return '#ef4444';
    default:
      return '#a1a1aa';
  }
}

function BrandIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="64" height="64" rx="10" fill="#000000" />
      <path d="M19 45L45 19" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="square" />
      <path d="M25 19H45V39" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="square" />
      <rect x="17" y="17" width="6" height="6" fill="#B38B6D" />
    </svg>
  );
}

function DashboardApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [previewProjects, setPreviewProjects] = useState<ProjectRecord[]>(buildGuestPreviewProjects);
  const [loadingProjects, setLoadingProjects] = useState(false);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ProjectCategory>('All');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [checkingIds, setCheckingIds] = useState<Set<string>>(new Set());
  const [checkingAll, setCheckingAll] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<string>('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setProjects([]);
      setLoadingProjects(false);
      return;
    }

    setLoadingProjects(true);
    const unsubscribe = subscribeUserProjects(
      user.uid,
      (items) => {
        setProjects(items);
        setLoadingProjects(false);
      },
      (err) => {
        console.error(err);
        setLoadingProjects(false);
        showToast('Could not sync projects.');
      },
    );
    return unsubscribe;
  }, [authReady, user, showToast]);

  const activeProjects = user ? projects : previewProjects;

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProjects.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.url.toLowerCase().includes(q) ||
        p.host.toLowerCase().includes(q)
      );
    });
  }, [activeProjects, categoryFilter, search]);

  const featuredProject = useMemo(() => {
    if (!activeProjects.length) return null;
    return activeProjects.find((p) => p.pinned) || activeProjects[0];
  }, [activeProjects]);

  const stats = useMemo(() => {
    const total = activeProjects.length;
    const online = activeProjects.filter((p) => p.lastStatus === 'online').length;
    const measured = activeProjects.filter((p) => p.lastLatencyMs > 0);
    const avgLatency = measured.length
      ? Math.round(measured.reduce((sum, p) => sum + p.lastLatencyMs, 0) / measured.length)
      : 0;
    return { total, online, avgLatency };
  }, [activeProjects]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in.');
    } catch {
      showToast('Sign-in canceled.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setDrawerOpen(false);
      setEditingProject(null);
      showToast('Signed out.');
    } catch {
      showToast('Could not sign out.');
    }
  };

  const handleSeedSamples = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      const seeded = await seedSampleProjectsOnce(user.uid);
      showToast(seeded ? 'Added sample builds.' : 'Samples already loaded.');
    } catch {
      showToast('Could not load samples.');
    } finally {
      setSeeding(false);
    }
  };

  const handleCheckOne = async (project: ProjectRecord) => {
    setCheckingIds((prev) => new Set(prev).add(project.id));
    try {
      const result = await checkEndpointStatus(project.url);
      if (user) {
        await recordProjectStatus(
          user.uid,
          project.id,
          result.status,
          result.httpCode,
          result.latencyMs,
          result.checkedAt,
        );
      } else {
        setPreviewProjects((prev) =>
          prev.map((p) =>
            p.id === project.id
              ? {
                  ...p,
                  lastStatus: result.status,
                  lastHttpCode: result.httpCode,
                  lastLatencyMs: result.latencyMs,
                  lastCheckedAt: result.checkedAt,
                }
              : p,
          ),
        );
      }
      const code = result.httpCode > 0 ? ` ${result.httpCode}` : '';
      showToast(`${project.name}: ${formatStatusLabel(result.status)}${code}`);
    } catch {
      showToast(`Check failed for ${project.name}.`);
    } finally {
      setCheckingIds((prev) => {
        const next = new Set(prev);
        next.delete(project.id);
        return next;
      });
    }
  };

  const handleCheckAll = async () => {
    if (!activeProjects.length || checkingAll) return;
    setCheckingAll(true);
    setCheckingIds(new Set(activeProjects.map((p) => p.id)));

    try {
      const targets = activeProjects.slice(0, 20);
      const results = await checkBatchEndpointStatus(targets.map((p) => p.url));

      if (user) {
        await Promise.all(
          targets.map((p, idx) => {
            const res = results[idx];
            if (!res) return Promise.resolve();
            return recordProjectStatus(user.uid, p.id, res.status, res.httpCode, res.latencyMs, res.checkedAt);
          }),
        );
      } else {
        setPreviewProjects((prev) =>
          prev.map((p) => {
            const idx = targets.findIndex((t) => t.id === p.id);
            const res = idx >= 0 ? results[idx] : undefined;
            if (!res) return p;
            return {
              ...p,
              lastStatus: res.status,
              lastHttpCode: res.httpCode,
              lastLatencyMs: res.latencyMs,
              lastCheckedAt: res.checkedAt,
            };
          }),
        );
      }
      showToast(`Checked ${targets.length} links.`);
    } catch {
      showToast('Status check failed.');
    } finally {
      setCheckingIds(new Set());
      setCheckingAll(false);
    }
  };

  const openAddDrawer = () => {
    if (!user) {
      void handleSignIn();
      return;
    }
    setEditingProject(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (project: ProjectRecord) => {
    setEditingProject(project);
    setDrawerOpen(true);
  };

  const handleSaveProject = async (input: ProjectFormInput) => {
    if (!user) return;
    setSaving(true);
    try {
      if (editingProject) {
        await updateProjectDetails(user.uid, editingProject.id, input, editingProject.sortOrder);
        showToast(`Saved ${input.name}.`);
      } else {
        const nextOrder = projects.length ? Math.max(...projects.map((p) => p.sortOrder)) + 1 : 0;
        await createProject(user.uid, input, nextOrder);
        showToast(`Added ${input.name}.`);
      }
      setDrawerOpen(false);
      setEditingProject(null);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProject = async (project: ProjectRecord) => {
    if (!user) return;
    setSaving(true);
    try {
      await removeProject(user.uid, project.id);
      setDrawerOpen(false);
      setEditingProject(null);
      showToast(`Removed ${project.name}.`);
    } catch {
      showToast('Could not remove project.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (project: ProjectRecord) => {
    if (!user) return;
    try {
      await toggleProjectPinned(user.uid, project.id, !project.pinned);
    } catch {
      showToast('Could not update pin.');
    }
  };

  const featuredUrl = featuredProject && /^https?:\/\//i.test(featuredProject.url) ? featuredProject.url : '#';

  return (
    <div className="min-h-screen bg-white text-black pb-20 md:pb-0">
      {/* Minimal 3-Zone Header */}
      <header className="sticky top-0 z-40 h-14 bg-white/95 backdrop-blur-sm border-b border-[#E5E7EB]">
        <div className="max-w-[72rem] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-[17px] font-medium tracking-[-0.025em] text-black whitespace-nowrap shrink-0"
          >
            <BrandIcon />
            Launchdeck
          </a>

          <div className="flex items-center gap-4 shrink-0">
            {user && (
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                className="hidden sm:inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.08em] text-[#4B5563] hover:text-black transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign out
              </button>
            )}
            <button
              type="button"
              onClick={user ? openAddDrawer : handleSignIn}
              disabled={authBusy}
              className="swiss-button min-h-[38px] py-2 px-4 text-xs"
            >
              {user ? (
                <>
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Add
                </>
              ) : authBusy ? (
                'Signing in…'
              ) : (
                'Sign in'
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Compact Atmospheric Hero with ColorBends + ReflectiveCard */}
        <section className="relative bg-black text-white overflow-hidden">
          <div className="absolute inset-0 pointer-events-none opacity-85">
            <ColorBends
              colors={COLOR_BENDS_PALETTE}
              rotation={90}
              speed={0.22}
              scale={1}
              frequency={1}
              warpStrength={1}
              mouseInfluence={1}
              noise={0.14}
              parallax={0.5}
              iterations={1}
              intensity={1.4}
              bandWidth={6}
              transparent
            />
          </div>
          <div className="absolute inset-0 bg-black/48 pointer-events-none" aria-hidden="true" />

          <div className="relative z-10 max-w-[72rem] mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              <div className="lg:col-span-7">
                <h1 className="text-[clamp(2.5rem,5.5vw,4.5rem)] font-light text-white tracking-[-0.03em] leading-[1.02] max-w-lg">
                  Shipped builds. One tap.
                </h1>
                <p className="mt-4 text-base text-white/80 max-w-md font-normal">
                  Your live deployments, previewed and checked in one clean place.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  {featuredProject ? (
                    <a
                      href={featuredUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="swiss-button swiss-button--inverse swiss-hero-focus"
                    >
                      Open {featuredProject.name}
                      <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={openAddDrawer}
                      className="swiss-button swiss-button--inverse swiss-hero-focus"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      Add project
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleCheckAll}
                    disabled={checkingAll || !activeProjects.length}
                    className="swiss-button swiss-button--ghost-inverse swiss-hero-focus"
                  >
                    <RefreshCw className={`w-4 h-4 ${checkingAll ? 'animate-spin' : ''}`} aria-hidden="true" />
                    {checkingAll ? 'Checking…' : 'Check all'}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 flex justify-center lg:justify-end">
                <a
                  href={featuredUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={featuredProject ? `Open ${featuredProject.name}` : 'Featured project'}
                  className="block rounded-[20px] swiss-hero-focus"
                >
                  <ReflectiveCard
                    name={featuredProject ? featuredProject.name : 'Launchdeck'}
                    role={
                      featuredProject
                        ? formatHostname(featuredProject.url)
                        : 'Pin any project here'
                    }
                    badge={featuredProject ? featuredProject.category : 'Pinned'}
                    status={featuredProject ? formatStatusLabel(featuredProject.lastStatus) : 'Ready'}
                    statusColor={getStatusDotColor(featuredProject?.lastStatus || 'unknown')}
                    idLabel={featuredProject && featuredProject.lastHttpCode > 0 ? 'Status' : 'Quick launch'}
                    idValue={
                      featuredProject && featuredProject.lastHttpCode > 0
                        ? `${featuredProject.lastHttpCode} · ${featuredProject.lastLatencyMs} ms`
                        : 'Tap to open'
                    }
                    theme="dark"
                    width={300}
                    height={340}
                    radius={20}
                    tint="#ffffff"
                    metalness={0.95}
                    roughness={0.3}
                    blurStrength={6}
                    shine={1.05}
                    glare={0.45}
                  />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Minimalist Projects Band */}
        <section id="projects" className="bg-white">
          <div className="max-w-[72rem] mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-14">
            {/* Compact Toolbar: Summary · Search · View toggle */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[#E5E7EB]">
              <div className="flex items-baseline gap-2.5 text-sm text-[#4B5563] tabular-nums">
                <span className="text-black font-medium">
                  {stats.total} {stats.total === 1 ? 'build' : 'builds'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{stats.online} online</span>
                {stats.avgLatency > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-xs">{stats.avgLatency} ms avg</span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 w-full md:w-auto">
                <div className="relative flex-1 md:w-60">
                  <Search
                    className="w-4 h-4 text-[#4B5563] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search builds…"
                    aria-label="Search deployed projects"
                    className="swiss-input min-h-[40px] py-2 pl-9 text-sm"
                  />
                </div>

                <div className="flex border border-black shrink-0" role="group" aria-label="View mode">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Card grid view"
                    aria-pressed={viewMode === 'grid'}
                    className={`min-w-[40px] min-h-[40px] flex items-center justify-center transition-colors cursor-pointer ${
                      viewMode === 'grid' ? 'bg-black text-white' : 'bg-white text-black hover:bg-[#F5F1E8]'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="Compact list view"
                    aria-pressed={viewMode === 'list'}
                    className={`min-w-[40px] min-h-[40px] flex items-center justify-center transition-colors cursor-pointer ${
                      viewMode === 'list' ? 'bg-black text-white' : 'bg-white text-black hover:bg-[#F5F1E8]'
                    }`}
                  >
                    <List className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Minimal Category Underline Filter */}
            <div className="flex items-center gap-5 overflow-x-auto py-4 mb-6">
              {(['All', ...PROJECT_CATEGORIES] as const).map((cat) => {
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`text-xs uppercase tracking-[0.1em] whitespace-nowrap shrink-0 pb-1.5 border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'text-black border-black font-medium'
                        : 'text-[#4B5563] border-transparent hover:text-black'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {loadingProjects ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="border-t-2 border-[#E5E7EB] pt-5 animate-pulse">
                    <div className="w-full aspect-[16/10] bg-[#F5F1E8] mb-4" />
                    <div className="h-5 w-40 bg-[#F5F1E8] mb-2" />
                    <div className="h-3 w-28 bg-[#F5F1E8]" />
                  </div>
                ))}
              </div>
            ) : !activeProjects.length && user ? (
              <div className="border-t-2 border-black py-12 max-w-md">
                <h2 className="text-2xl font-light text-black mb-2">No builds yet.</h2>
                <p className="text-sm text-[#4B5563] mb-6">
                  Add a live URL to open it in one tap, or load samples to try it out.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button type="button" onClick={openAddDrawer} className="swiss-button">
                    Add project
                  </button>
                  <button
                    type="button"
                    onClick={handleSeedSamples}
                    disabled={seeding}
                    className="swiss-button swiss-button--outline"
                  >
                    {seeding ? 'Loading…' : 'Load samples'}
                  </button>
                </div>
              </div>
            ) : !filteredProjects.length ? (
              <div className="py-12 text-sm text-[#4B5563]">
                No matches.
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('All');
                  }}
                  className="ml-2 underline text-black cursor-pointer"
                >
                  Reset
                </button>
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
                {filteredProjects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    isChecking={checkingIds.has(project.id)}
                    canEdit={Boolean(user)}
                    onCheckStatus={handleCheckOne}
                    onTogglePin={handleTogglePin}
                    onEdit={openEditDrawer}
                  />
                ))}
              </div>
            ) : (
              <div className="border-t-2 border-black">
                {filteredProjects.map((project) => (
                  <ProjectListRow
                    key={project.id}
                    project={project}
                    isChecking={checkingIds.has(project.id)}
                    canEdit={Boolean(user)}
                    onCheckStatus={handleCheckOne}
                    onTogglePin={handleTogglePin}
                    onEdit={openEditDrawer}
                  />
                ))}
              </div>
            )}

            {!user && authReady && (
              <div className="mt-14 pt-6 border-t border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-sm text-[#4B5563]">
                  Previewing sample builds. Sign in to save and sync your own links.
                </p>
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={authBusy}
                  className="swiss-button swiss-button--outline"
                >
                  Sign in with Google
                </button>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Mobile Bottom Thumb Bar (56px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white border-t border-[#E5E7EB] grid grid-cols-3 pb-safe"
      >
        <button
          type="button"
          onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
          className="flex flex-col items-center justify-center gap-0.5 text-black text-[10px] uppercase tracking-[0.08em] cursor-pointer"
        >
          {viewMode === 'grid' ? (
            <List className="w-4 h-4" aria-hidden="true" />
          ) : (
            <LayoutGrid className="w-4 h-4" aria-hidden="true" />
          )}
          {viewMode === 'grid' ? 'List' : 'Grid'}
        </button>
        <button
          type="button"
          onClick={handleCheckAll}
          disabled={checkingAll || !activeProjects.length}
          className="flex flex-col items-center justify-center gap-0.5 text-black text-[10px] uppercase tracking-[0.08em] cursor-pointer disabled:opacity-40"
        >
          <RefreshCw className={`w-4 h-4 ${checkingAll ? 'animate-spin' : ''}`} aria-hidden="true" />
          Check
        </button>
        <button
          type="button"
          onClick={openAddDrawer}
          className="flex flex-col items-center justify-center gap-0.5 bg-black text-white text-[10px] uppercase tracking-[0.08em] cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          {user ? 'Add' : 'Sign in'}
        </button>
      </nav>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:w-auto z-50 bg-black text-white px-5 py-3 text-xs uppercase tracking-[0.08em]"
        >
          {toast}
        </div>
      )}

      <ProjectFormDrawer
        open={drawerOpen}
        editing={editingProject}
        saving={saving}
        onClose={() => {
          setDrawerOpen(false);
          setEditingProject(null);
        }}
        onSubmit={handleSaveProject}
        onDelete={handleDeleteProject}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardApp />
    </ErrorBoundary>
  );
}
