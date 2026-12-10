import '../../styles/shadcn.css';
import '../../components/team-workspace.css';
import { AuthProvider } from './auth-provider';
import { projectUrl, publicKey } from '../../lib/pm-config';

export default async function PmLayout({ children }) {
  const publishableKey = await publicKey();

  return (
    <>
      <link rel="stylesheet" href="/workspace-type.css" />
      <AuthProvider
        url={projectUrl}
        publishableKey={publishableKey}
      >
        {children}
      </AuthProvider>
    </>
  );
}
