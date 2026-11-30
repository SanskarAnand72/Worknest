import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-background text-foreground">
      <div className="max-w-md w-full text-center space-y-4">
        <h2 className="text-3xl font-bold tracking-tight">404 - Page Not Found</h2>
        <p className="text-sm text-muted-foreground">
          The requested page could not be located in this workspace.
        </p>
        <div>
          <Link
            href="/"
            className="inline-flex items-center px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity"
          >
            Return to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
