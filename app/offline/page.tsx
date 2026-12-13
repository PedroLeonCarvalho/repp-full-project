export const metadata = { title: "Sem conexão | REPP" };

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-extrabold text-zinc-50">Sem conexão</h1>
      <p className="max-w-sm text-sm text-zinc-400">
        Não foi possível carregar esta página. Se você abriu o REPP online ao menos uma vez neste
        aparelho, volte ao início para ver o repertório e as partituras salvos.
      </p>
      {/* A plain link: this page must not depend on JS to work offline. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a
        href="/"
        className="rounded-2xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950"
      >
        Tentar novamente
      </a>
    </main>
  );
}
