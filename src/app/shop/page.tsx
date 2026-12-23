export default function Shop() {
  return (
    <div className="space-y-6">
      <div className="card">
        <h1 className="text-2xl font-bold text-emerald-400 mb-1">Shop & Profile</h1>
        <p className="text-slate-400 text-sm">Coming Soon shop preview & admin season tools.</p>
      </div>

      <div className="card">
        <h2 className="font-bold text-slate-100 mb-4">Shop Items (Coming Soon)</h2>
        <p className="text-slate-500 text-sm">Read from shop_items_placeholder table (Phase 3).</p>
      </div>

      <div className="card">
        <h2 className="font-bold text-slate-100 mb-4">Admin: End Season & Award Monthly Titles</h2>
        <p className="text-slate-500 text-sm mb-3">
          Calculates the 8 monthly winners, sets active_title, and resets season_xp to 0.
        </p>
        <form action="/api/admin/season-reset" method="POST" className="space-y-3">
          <button className="btn-primary">End Season & Award Titles</button>
        </form>
      </div>
    </div>
  );
}
