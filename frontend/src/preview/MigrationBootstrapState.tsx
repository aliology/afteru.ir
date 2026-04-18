interface MigrationBootstrapStateProps {
  bootstrapError: string;
  isBootstrapping: boolean;
}

export function MigrationBootstrapState({
  bootstrapError,
  isBootstrapping
}: MigrationBootstrapStateProps) {
  if (isBootstrapping) {
    return (
      <main className="migrationAppShell">
        <section className="migrationThreadsSection">
          <div className="migrationInlineLoader" aria-live="polite">
            <div className="app-page-loader-spinner" aria-hidden="true"></div>
            <div className="app-page-loader-text">در حال آماده‌سازی برنامه...</div>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="migrationAppShell">
      <section className="migrationThreadsSection">
        <div className="migrationStateCard migrationStateCardError">
          <h1 className="migrationStateTitle">برنامه شروع نشد</h1>
          <p className="migrationStateCopy">{bootstrapError || "داده قابل استفاده‌ای از راه‌اندازی اولیه دریافت نشد."}</p>
        </div>
      </section>
    </main>
  );
}
