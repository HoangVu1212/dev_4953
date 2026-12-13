import { useReadQuery } from './api';

type WorkspaceBranding = { workspaceName?: string; contact?: string };

export function useWorkspaceBranding() {
  const { data, isLoading } = useReadQuery(
    { url: '/system/branding', tag: 'Settings' },
    { refetchOnMountOrArgChange: true },
  );
  return { ...(data?.data as WorkspaceBranding | undefined), isLoading };
}
