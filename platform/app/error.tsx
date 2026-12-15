'use client'

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-6 text-center">
      <div className="luxury-card w-full p-8">
        <h1 className="font-serif-display text-4xl font-semibold">Something went wrong</h1>
        <p className="mt-3 text-sm leading-relaxed opacity-75">
          Please try again. If the problem persists, contact us on WhatsApp.
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-6 inline-block rounded-full bg-[var(--accent)] px-7 py-3.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-foreground)]"
        >
          Try again
        </button>
      </div>
    </main>
  )
}
