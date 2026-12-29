import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import AdminDiagnosticGate from '@/components/AdminDiagnosticGate';
const h = vi.hoisted(() => ({ session: null as { user: { id: string } } | null, getUser: vi.fn(), role: vi.fn() }));
vi.mock('@/contexts/authContextValue', () => ({ useAuth: () => ({ session: h.session, loading: false }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getUser: h.getUser }, rpc: () => ({ abortSignal: h.role }) } }));
afterEach(cleanup);
beforeEach(() => { vi.clearAllMocks(); h.session = { user: { id: 'admin' } }; h.getUser.mockResolvedValue({ data: { user: { id: 'admin' } }, error: null }); });
function show() { return render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><AdminDiagnosticGate><span>Private diagnostic</span></AdminDiagnosticGate></QueryClientProvider>); }
it('never mounts diagnostics or calls Admin APIs without a signed-in account', () => { h.session = null; show(); expect(screen.queryByText('Private diagnostic')).toBeNull(); expect(h.getUser).not.toHaveBeenCalled(); });
it('mounts diagnostic tools only after a verified Admin answer', async () => { h.role.mockResolvedValue({ data: true, error: null }); show(); expect(await screen.findByText('Private diagnostic')).toBeVisible(); });
it('denies a verified non-Admin account', async () => { h.role.mockResolvedValue({ data: false, error: null }); show(); await screen.findByText(/Diagnostic access denied/); expect(screen.queryByText('Private diagnostic')).toBeNull(); });
it('does not query role or mount tools when the verified identity differs', async () => { h.getUser.mockResolvedValue({ data: { user: { id: 'different' } }, error: null }); show(); await waitFor(() => expect(screen.getByText(/Diagnostic access denied/)).toBeVisible()); expect(h.role).not.toHaveBeenCalled(); });
it('fails closed when the role check fails', async () => { h.role.mockResolvedValue({ data: null, error: new Error('unavailable') }); show(); await screen.findByText(/Diagnostic access denied/); expect(screen.queryByText('Private diagnostic')).toBeNull(); });
