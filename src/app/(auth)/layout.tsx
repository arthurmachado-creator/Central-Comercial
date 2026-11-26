export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_bottom_left,rgba(200,212,58,0.18),transparent_55%),#050505] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-marca-600">Grupo Silva</p>
          <h1 className="font-display text-4xl uppercase leading-none tracking-wide text-slate-900 sm:text-5xl">Comando da operação</h1>
          <p className="mt-2 text-sm text-slate-500">Central comercial do time</p>
        </div>
        <div className="cartao p-6 shadow-2xl sm:p-8">{children}</div>
      </div>
    </main>
  );
}
