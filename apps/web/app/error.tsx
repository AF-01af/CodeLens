"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="state-page"><h1>Couldn’t open this page</h1><p>Check your connection and try loading the workspace again.</p><button className="control" onClick={reset}>Try again</button> <a href="/">Return home</a></main>;
}
