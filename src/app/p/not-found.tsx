/**
 * A public page that can't be opened (1.17): the address is wrong, the page
 * is off, or its private link was revoked or has expired. It says the same
 * for all of them, and nothing about whose server this is.
 */
export default function PageNotAvailable() {
  return (
    <main className="mx-auto flex min-h-screen max-w-[460px] flex-col justify-center gap-3 px-6 py-16">
      <h1 className="font-serif text-title text-pretty">This page isn&apos;t available</h1>
      <p className="text-lead text-pretty text-muted">The link may be mistyped, or it no longer works. Ask the person who sent it to you for a new one.</p>
    </main>
  );
}
