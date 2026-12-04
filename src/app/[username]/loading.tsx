export default function ProfileLoading() {
  return (
    <main className="public-page public-page-refresh profile-loading-page" aria-busy="true" aria-live="polite">
      <section className="public-profile-stage profile-loading-stage" aria-label="Loading profile">
        <div className="profile-loading-card">
          <div className="profile-loading-identity">
            <span className="profile-loading-avatar" />
            <span className="profile-loading-line profile-loading-name" />
            <span className="profile-loading-line profile-loading-handle" />
            <span className="profile-loading-line profile-loading-bio" />
            <span className="profile-loading-line profile-loading-bio-short" />
          </div>
          <div className="profile-loading-content">
            <span className="profile-loading-line profile-loading-block" />
            <span className="profile-loading-line profile-loading-block" />
            <span className="profile-loading-line profile-loading-block-short" />
          </div>
        </div>
        <p className="profile-loading-label">Loading profile…</p>
      </section>
    </main>
  );
}
