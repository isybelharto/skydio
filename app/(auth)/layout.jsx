import '../../styles/erp-v2.css';

export default function AuthLayout({ children }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {children}
    </div>
  );
}
