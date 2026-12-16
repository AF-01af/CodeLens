import { ThemeSwitcher } from "./ThemeSwitcher";

export function Landing() {
  return <main className="landing">
    <header><a className="brand" href="/"><span aria-hidden="true">⌘</span> CodeLens</a><nav aria-label="Public navigation"><a href="#workflow">How it works</a><ThemeSwitcher/><a className="control" href="/login">Sign in</a></nav></header>
    <section className="landing-hero"><div><h1>Better code starts with better feedback.</h1>
      <p>A classroom workspace for submitting code, reviewing a classmate’s reasoning, and showing what changed after feedback.</p>
      <a className="public-cta" href="/login?mode=register">Create a student account <span aria-hidden="true">→</span></a></div>
      <figure className="review-preview"><figcaption><span>Example peer review</span><b>average.js</b></figcaption>
        <pre><code>{"1  function average(values) {\n2    const sum = values.reduce((a, b) => a + b, 0);\n3    return sum / values.length;\n4  }"}</code></pre>
        <blockquote><small>Anonymous reviewer · Line 3</small><p>What should the function return when the list is empty?</p></blockquote></figure></section>
    <section id="workflow"><h2>From first submission to revision</h2><ol>
      <li><h3>Submit your code</h3><p>Open a course assignment, save a draft, and submit when you’re ready.</p></li>
      <li><h3>Review a classmate</h3><p>Read the original source and leave feedback on the lines that matter. Ask for an AI hint when you need one.</p></li>
      <li><h3>Show what changed</h3><p>Read anonymous feedback and save a revision. Instructors can follow participation and publish rubric scores.</p></li>
    </ol></section><footer><strong>CodeLens</strong><a href="/login">Classroom sign in →</a></footer></main>;
}
