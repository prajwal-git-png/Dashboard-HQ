import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Grid2x2,
  LogOut,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import ColorBends from './components/ColorBends';
import ReflectiveCard from './components/ReflectiveCard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProjectCard, formatHostname, formatStatusLabel } from './components/ProjectCard';
import { ProjectFormDrawer } from './components/ProjectFormDrawer';
import { StatusTable } from './components/StatusTable';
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

function DashboardApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [previewProjects, setPreviewProjects] = useState<ProjectRecord[]>(buildGuestPreviewProjects);
  const [loadingProjects, setLoadingProjects] = useState(false);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ProjectCategory>('All');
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
    const t = window.setTimeout(() => setToast(''), 3400);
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
        showToast('Could not sync projects. Check your connection.');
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
        p.host.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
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
    const issues = activeProjects.filter((p) => p.lastStatus === 'offline' || p.lastStatus === 'degraded').length;
    const measured = activeProjects.filter((p) => p.lastLatencyMs > 0);
    const avgLatency = measured.length
      ? Math.round(measured.reduce((sum, p) => sum + p.lastLatencyMs, 0) / measured.length)
      : 0;
    return { total, online, issues, avgLatency };
  }, [activeProjects]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in. Your launch deck is synced.');
    } catch {
      showToast('Sign-in was canceled or blocked.');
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
      showToast('Unable to sign out right now.');
    }
  };

  const handleSeedSamples = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      const seeded = await seedSampleProjectsOnce(user.uid);
      showToast(seeded ? 'Added sample projects to your deck.' : 'Sample projects were already added once.');
    } catch {
      showToast('Unable to add sample projects.');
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
      const codePart = result.httpCode > 0 ? ` (${result.httpCode})` : '';
      showToast(`${project.name}: ${formatStatusLabel(result.status)}${codePart}`);
    } catch {
      showToast(`Status check failed for ${project.name}.`);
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
    const ids = new Set(activeProjects.map((p) => p.id));
    setCheckingIds(ids);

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
      showToast(`Checked ${targets.length} deployed ${targets.length === 1 ? 'link' : 'links'}.`);
    } catch {
      showToast('Unable to complete status check.');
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
        showToast(`Updated ${input.name}.`);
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
      showToast('Unable to remove project.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (project: ProjectRecord) => {
    if (!user) return;
    try {
      await toggleProjectPinned(user.uid, project.id, !project.pinned);
      showToast(project.pinned ? `Unpinned ${project.name}.` : `Pinned ${project.name} to hero.`);
    } catch {
      showToast('Could not update pinned state.');
    }
  };

  const featuredUrl = featuredProject && /^https?:\/\//i.test(featuredProject.url) ? featuredProject.url : '#';

  return (
    <div className="min-h-screen bg-white text-black pb-20 md:pb-0">
      {/* Top Bar Contract: 3 clean single-line zones */}
      <header className="sticky top-0 z-40 h-14 bg-white/95 backdrop-blur-sm border-b border-[#E5E7EB]">
        <div className="max-w-[72rem] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-medium tracking-[-0.02em] text-black whitespace-nowrap shrink-0"
          >
            Launchdeck
          </a>

          <nav className="hidden md:flex items-center gap-6 text-xs uppercase tracking-[0.1em] text-[#4B5563]">
            <a href="#featured" className="hover:text-black transition-colors whitespace-nowrap shrink-0">
              Featured
            </a>
            <a href="#projects" className="hover:text-black transition-colors whitespace-nowrap shrink-0">
              Projects
            </a>
            <a href="#status" className="hover:text-black transition-colors whitespace-nowrap shrink-0">
              Status
            </a>
            {user && (
              <button
                type="button"
                onClick={handleSignOut}
                className="hover:text-black transition-colors whitespace-nowrap shrink-0 uppercase cursor-pointer inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign out
              </button>
            )}
          </nav>

          <div className="flex items-center shrink-0">
            {user ? (
              <button
                type="button"
                onClick={openAddDrawer}
                className="swiss-button min-h-[38px] py-2 px-4 text-xs"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add project
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="swiss-button min-h-[38px] py-2 px-4 text-xs"
              >
                {authBusy ? 'Signing in…' : 'Sign in'}
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Band powered by ColorBends + ReflectiveCard */}
        <section
          id="featured"
          className="relative bg-black text-white overflow-hidden"
        >
          <div className="absolute inset-0 pointer-events-none opacity-85">
            <ColorBends
              colors={COLOR_BENDS_PALETTE}
              rotation={90}
              speed={0.2}
              scale={1}
              frequency={1}
              warpStrength={1}
              mouseInfluence={1}
              noise={0.15}
              parallax={0.5}
              iterations={1}
              intensity={1.35}
              bandWidth={6}
              transparent
            />
          </div>
          {/* Contrast scrim guaranteeing WCAG AA legibility for white hero copy */}
          <div className="absolute inset-0 bg-black/50 pointer-events-none" aria-hidden="true" />

          <div className="relative z-10 max-w-[72rem] mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
              <div className="lg:col-span-7">
                <p className="eyebrow eyebrow--inverse mb-4">
                  Deployed App Index
                  {user && (
                    <>
                      <span className="mx-2" aria-hidden="true">·</span>
                      Synced
                    </>
                  )}
                </p>
                <h1 className="text-[clamp(2.5rem,5vw,4.25rem)] font-light text-white tracking-[-0.025em] leading-[1.05] max-w-xl">
                  Open any live build in one tap.
                </h1>
                <p className="mt-5 text-base sm:text-lg text-white/85 max-w-lg leading-relaxed font-normal">
                  Skip digging through repositories to find preview links. Launchdeck keeps your deployed prototypes, thumbnails, and live HTTP checks in one clean grid.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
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
                      Add first project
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

                {!user && authReady && (
                  <p className="mt-5 text-xs text-white/75 tracking-[0.02em]">
                    Preview mode shown below. Sign in with Google to save, edit, and sync across mobile and desktop.
                  </p>
                )}
              </div>

              <div className="lg:col-span-5 flex justify-center lg:justify-end">
                <a
                  href={featuredUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={featuredProject ? `Launch featured project ${featuredProject.name}` : 'Launch featured project'}
                  className="block rounded-[24px] swiss-hero-focus"
                >
                  <ReflectiveCard
                    name={featuredProject ? featuredProject.name : 'No project pinned'}
                    role={
                      featuredProject
                        ? `${featuredProject.host || 'Live'} · ${formatHostname(featuredProject.url)}`
                        : 'Add your first deployed link'
                    }
                    badge={featuredProject ? featuredProject.category : 'Launchdeck'}
                    status={featuredProject ? formatStatusLabel(featuredProject.lastStatus) : 'Ready'}
                    statusColor={getStatusDotColor(featuredProject?.lastStatus || 'unknown')}
                    idLabel={featuredProject && featuredProject.lastHttpCode > 0 ? 'Last check' : 'Tap to launch'}
                    idValue={
                      featuredProject && featuredProject.lastHttpCode > 0
                        ? `HTTP ${featuredProject.lastHttpCode} · ${featuredProject.lastLatencyMs} ms`
                        : featuredProject
                          ? formatHostname(featuredProject.url)
                          : '0000 0000'
                    }
                    theme="dark"
                    width={312}
                    height={390}
                    radius={20}
                    tint="#ffffff"
                    metalness={0.95}
                    roughness={0.32}
                    blurStrength={6}
                    shine={1}
                    glare={0.45}
                  />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Full-width 4-Column Summary Strip */}
        <section className="bg-white swiss-section">
          <div className="max-w-[72rem] mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
              <div className="border-t border-black pt-3">
                <p className="eyebrow">Total builds</p>
                <p className="text-3xl font-light tabular-nums text-black mt-1">{stats.total}</p>
              </div>
              <div className="border-t border-black pt-3">
                <p className="eyebrow">Online</p>
                <p className="text-3xl font-light tabular-nums text-[#15803D] mt-1">{stats.online}</p>
              </div>
              <div className="border-t border-black pt-3">
                <p className="eyebrow">Needs attention</p>
                <p className={`text-3xl font-light tabular-nums mt-1 ${stats.issues > 0 ? 'text-[#B91C1C]' : 'text-black'}`}>
                  {stats.issues}
                </p>
              </div>
              <div className="border-t border-black pt-3">
                <p className="eyebrow">Avg response</p>
                <p className="text-3xl font-light tabular-nums text-black mt-1">
                  {stats.avgLatency > 0 ? `${stats.avgLatency} ms` : '—'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Project Grid Band */}
        <section id="projects" className="bg-white swiss-section">
          <div className="max-w-[72rem] mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-20">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
              <div>
                <p className="eyebrow mb-2">Directory</p>
                <h2 className="text-3xl sm:text-4xl font-light text-black">
                  Deployed projects
                </h2>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search
                    className="w-4 h-4 text-[#4B5563] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter by name or host…"
                    aria-label="Filter deployed projects"
                    className="swiss-input pl-9"
                  />
                </div>
                {user && (
                  <button
                    type="button"
                    onClick={openAddDrawer}
                    className="swiss-button"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    New link
                  </button>
                )}
              </div>
            </div>

            {/* Category filter bar */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-8 border-b border-[#E5E7EB]">
              {(['All', ...PROJECT_CATEGORIES] as const).map((cat) => {
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`min-h-[40px] px-4 py-2 text-xs uppercase tracking-[0.08em] whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                      active
                        ? 'bg-black text-white border-black'
                        : 'bg-white text-black border-transparent hover:border-[#B38B6D]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {loadingProjects ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="border-t-2 border-[#E5E7EB] pt-5 animate-pulse">
                    <div className="h-3 w-32 bg-[#F5F1E8] mb-3" />
                    <div className="w-full aspect-[16/9] bg-[#F5F1E8] mb-4" />
                    <div className="h-6 w-48 bg-[#F5F1E8] mb-2" />
                    <div className="h-3 w-36 bg-[#F5F1E8]" />
                  </div>
                ))}
              </div>
            ) : !activeProjects.length && user ? (
              <div className="border-t-2 border-black py-12 max-w-xl">
                <p className="eyebrow mb-2">Empty Deck</p>
                <h3 className="text-2xl font-light text-black mb-3">
                  Your launch deck is ready.
                </h3>
                <p className="text-sm text-[#4B5563] mb-6 leading-relaxed">
                  Add your first deployed URL to open it in one tap from your phone, or load four sample projects to explore the layout and status checks.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button type="button" onClick={openAddDrawer} className="swiss-button">
                    Add first project
                  </button>
                  <button
                    type="button"
                    onClick={handleSeedSamples}
                    disabled={seeding}
                    className="swiss-button swiss-button--outline"
                  >
                    {seeding ? 'Adding…' : 'Load sample projects'}
                  </button>
                </div>
              </div>
            ) : !filteredProjects.length ? (
              <div className="border-t border-[#E5E7EB] py-12 text-sm text-[#4B5563]">
                No projects match your current filter.
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('All');
                  }}
                  className="ml-3 underline text-black cursor-pointer"
                >
                  Clear filters
                </button>
              </div>
            ) : (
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
            )}
          </div>
        </section>

        {/* Warm Paper Band: Status Matrix */}
        <section id="status" className="band swiss-section">
          <div className="max-w-[72rem] mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-20">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <p className="eyebrow mb-2">Live Health</p>
                <h2 className="text-3xl sm:text-4xl font-light text-black">
                  Endpoint status checks
                </h2>
              </div>
              <button
                type="button"
                onClick={handleCheckAll}
                disabled={checkingAll || !activeProjects.length}
                className="swiss-button swiss-button--outline"
              >
                <RefreshCw className={`w-4 h-4 ${checkingAll ? 'animate-spin' : ''}`} aria-hidden="true" />
                {checkingAll ? 'Checking all…' : 'Check all links'}
              </button>
            </div>

            <StatusTable
              projects={activeProjects}
              checkingIds={checkingIds}
              onCheckOne={handleCheckOne}
            />
          </div>
        </section>
      </main>

      {/* Quiet Swiss Footer */}
      <footer className="bg-white swiss-section">
        <div className="max-w-[72rem] mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#4B5563]">
          <span>Launchdeck — Deployed project index</span>
          {user ? (
            <div className="flex items-center gap-4">
              <span className="truncate max-w-[220px]">{user.email}</span>
              <button
                type="button"
                onClick={handleSignOut}
                className="text-black underline cursor-pointer whitespace-nowrap"
              >
                Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="text-black underline cursor-pointer whitespace-nowrap"
            >
              Sign in with Google
            </button>
          )}
        </div>
      </footer>

      {/* Mobile Thumb-Zone Bottom Bar (56px, paired with 56px top bar = 112px < 15% of mobile viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white border-t border-[#E5E7EB] grid grid-cols-4 pb-safe"
      >
        <a
          href="#projects"
          className="flex flex-col items-center justify-center gap-0.5 text-black text-[10px] uppercase tracking-[0.06em]"
        >
          <Grid2x2 className="w-4 h-4" aria-hidden="true" />
          Projects
        </a>
        <a
          href="#status"
          className="flex flex-col items-center justify-center gap-0.5 text-black text-[10px] uppercase tracking-[0.06em]"
        >
          <Activity className="w-4 h-4" aria-hidden="true" />
          Status
        </a>
        <button
          type="button"
          onClick={handleCheckAll}
          disabled={checkingAll || !activeProjects.length}
          className="flex flex-col items-center justify-center gap-0.5 text-black text-[10px] uppercase tracking-[0.06em] cursor-pointer disabled:opacity-40"
        >
          <RefreshCw className={`w-4 h-4 ${checkingAll ? 'animate-spin' : ''}`} aria-hidden="true" />
          Check
        </button>
        <button
          type="button"
          onClick={openAddDrawer}
          className="flex flex-col items-center justify-center gap-0.5 bg-black text-white text-[10px] uppercase tracking-[0.06em] cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          {user ? 'Add' : 'Sign in'}
        </button>
      </nav>

      {/* Subtle Toast Notice */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-18 md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:w-auto z-50 bg-black text-white px-5 py-3 text-xs uppercase tracking-[0.08em] border border-white/20"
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
