import type { Metadata } from "next";
import SurveyForm from "./SurveyForm";

export const metadata: Metadata = {
  title: "LEV Robotic Case Readiness Survey",
  description: "Tell us how your team handles robotic case readiness and which LEV features would be useful.",
};

export default function ResearchPage() {
  return <main className="research-page">
    <header className="research-nav">
      <a className="research-brand" href="/"><span className="brand-mark">L</span><span><strong>LEV</strong><small>Workflow survey</small></span></a>
      <div><span>No name required</span><a href="/">Open the prototype →</a></div>
    </header>

    <div className="research-layout">
      <section className="research-intro">
        <p className="eyebrow">LEV WORKFLOW SURVEY · ABOUT 3 MINUTES</p>
        <h1>How does your team know a robotic case is ready?</h1>
        <p className="research-lede">LEV is an early software prototype for tracking the people, equipment, and checks required before a robotic procedure. This survey asks where the current process gets messy and what would actually be useful.</p>

        <div className="research-promises">
          <div><span>01</span><p><strong>No meeting</strong><small>Answer on your own time.</small></p></div>
          <div><span>02</span><p><strong>No identifying details</strong><small>Do not include names, case numbers, or facilities.</small></p></div>
          <div><span>03</span><p><strong>Optional follow-up</strong><small>Add an email only if you want to test LEV.</small></p></div>
        </div>

        <article className="research-concept">
          <div><p className="eyebrow">WHAT LEV DOES TODAY</p><span>LEV Preflight</span></div>
          <h2>One list of the issues that can hold up a case.</h2>
          <p>If equipment or staffing changes, LEV rechecks the case, reopens outdated verification, and assigns the next step to the right role.</p>
          <div className="concept-flow"><span>Status changes</span><b>→</b><span>Case rechecked</span><b>→</b><span>Task assigned</span></div>
        </article>
      </section>

      <SurveyForm />
    </div>

    <footer className="research-footer"><span>LEV · Logistics, Equipment, Verification</span><p>This is product feedback. It is not clinical research, medical advice, or a request for confidential information.</p></footer>
  </main>;
}
