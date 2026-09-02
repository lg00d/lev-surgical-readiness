"use client";

import { FormEvent, useState } from "react";
import {
  blockerOptions,
  experienceRanges,
  featureOptions,
  researchRoles,
  testerInterestOptions,
  toolOptions,
  workSettings,
} from "../../lib/research";

type SurveyValues = {
  role: string;
  experienceRange: string;
  workSetting: string;
  readinessConfidence: number;
  blockers: string[];
  currentTools: string[];
  workflowFriction: string;
  valuableFeatures: string[];
  testerInterest: string;
  contactEmail: string;
  consent: boolean;
  website: string;
};

const initialValues: SurveyValues = {
  role: "",
  experienceRange: "",
  workSetting: "",
  readinessConfidence: 0,
  blockers: [],
  currentTools: [],
  workflowFriction: "",
  valuableFeatures: [],
  testerInterest: "",
  contactEmail: "",
  consent: false,
  website: "",
};

function ChoiceGroup({ options, selected, onToggle, maximum }: { options: readonly string[]; selected: string[]; onToggle: (value: string) => void; maximum?: number }) {
  return <div className="survey-choice-grid">{options.map((option) => {
    const active = selected.includes(option);
    const disabled = !active && maximum !== undefined && selected.length >= maximum;
    return <label className={`survey-choice ${active ? "selected" : ""} ${disabled ? "disabled" : ""}`} key={option}>
      <input type="checkbox" checked={active} disabled={disabled} onChange={() => onToggle(option)} />
      <span>{active ? "✓" : "+"}</span>{option}
    </label>;
  })}</div>;
}

export default function SurveyForm() {
  const [step, setStep] = useState(1);
  const [values, setValues] = useState(initialValues);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [complete, setComplete] = useState(false);
  const [copied, setCopied] = useState(false);

  function toggle(field: "blockers" | "currentTools" | "valuableFeatures", value: string) {
    setValues((current) => ({ ...current, [field]: current[field].includes(value) ? current[field].filter((item) => item !== value) : [...current[field], value] }));
    setError("");
  }

  function next() {
    if (step === 1 && (!values.role || !values.experienceRange || !values.workSetting)) {
      setError("Choose one answer for each question before continuing.");
      return;
    }
    if (step === 2 && (!values.blockers.length || !values.readinessConfidence)) {
      setError("Choose at least one blocker and a readiness-confidence rating.");
      return;
    }
    setError("");
    setStep((current) => Math.min(3, current + 1));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!values.valuableFeatures.length || !values.testerInterest) {
      setError("Choose at least one useful concept and your testing preference.");
      return;
    }
    if ((values.testerInterest === "yes" || values.testerInterest === "maybe") && !values.contactEmail.trim()) {
      setError("Add an email so we have somewhere to send a testing invitation.");
      return;
    }
    if (!values.consent) {
      setError("Please confirm the product-discovery consent statement.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/research", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(values) });
      const payload = await response.json() as { ok?: boolean; error?: string };
      if (!response.ok) throw new Error(payload.error || "Unable to save your response.");
      setComplete(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save your response.");
    } finally {
      setSubmitting(false);
    }
  }

  async function copySurvey() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch { setCopied(false); }
  }

  if (complete) return <section className="survey-card survey-success" aria-live="polite">
    <span className="success-mark">✓</span>
    <p className="eyebrow">RESPONSE RECEIVED</p>
    <h2>Thanks. Your response was saved.</h2>
    <p>If you asked to test the product, we will use the email you provided only to contact you about LEV testing.</p>
    <div className="success-actions"><a href="/">Try the interactive prototype</a><button type="button" onClick={() => void copySurvey()}>{copied ? "Link copied" : "Share this survey"}</button></div>
    <small>No patient, employer or facility information is needed to explore the demo.</small>
  </section>;

  return <form className="survey-card" onSubmit={submit}>
    <div className="survey-progress"><div><span>STEP {step} OF 3</span><small>{step === 1 ? "Your role" : step === 2 ? "Current process" : "LEV features"}</small></div><div><span style={{ width: `${step * 33.333}%` }} /></div></div>

    {step === 1 && <div className="survey-step">
      <div className="survey-heading"><p className="eyebrow">ABOUT YOU</p><h2>What is your role?</h2><p>Choose the options closest to your current work or training.</p></div>
      <label className="survey-field">Role or closest perspective<select value={values.role} onChange={(event) => setValues({ ...values, role: event.target.value })}><option value="">Select one</option>{researchRoles.map((option) => <option key={option}>{option}</option>)}</select></label>
      <label className="survey-field">Experience in or around healthcare operations<select value={values.experienceRange} onChange={(event) => setValues({ ...values, experienceRange: event.target.value })}><option value="">Select one</option>{experienceRanges.map((option) => <option key={option}>{option}</option>)}</select></label>
      <label className="survey-field">Primary work or learning setting<select value={values.workSetting} onChange={(event) => setValues({ ...values, workSetting: event.target.value })}><option value="">Select one</option>{workSettings.map((option) => <option key={option}>{option}</option>)}</select></label>
    </div>}

    {step === 2 && <div className="survey-step">
      <div className="survey-heading"><p className="eyebrow">CURRENT PROCESS</p><h2>What creates last-minute work?</h2><p>Answer based on your work, training, or observation.</p></div>
      <fieldset><legend>Most common problems before a case <small>Choose up to 3</small></legend><ChoiceGroup options={blockerOptions} selected={values.blockers} maximum={3} onToggle={(value) => toggle("blockers", value)} /></fieldset>
      <fieldset><legend>Tools used to coordinate readiness <small>Choose any that apply</small></legend><ChoiceGroup options={toolOptions} selected={values.currentTools} onToggle={(value) => toggle("currentTools", value)} /></fieldset>
      <fieldset><legend>How easy is it to tell whether a case is ready without checking several places?</legend><div className="confidence-scale">{[1, 2, 3, 4, 5].map((rating) => <label className={values.readinessConfidence === rating ? "selected" : ""} key={rating}><input type="radio" name="confidence" value={rating} checked={values.readinessConfidence === rating} onChange={() => setValues({ ...values, readinessConfidence: rating })} /><span>{rating}</span><small>{rating === 1 ? "Very difficult" : rating === 5 ? "Very easy" : ""}</small></label>)}</div></fieldset>
      <label className="survey-field">What should software handle better? <small>Optional. Do not include names, facilities, case numbers, or patient information.</small><textarea maxLength={800} value={values.workflowFriction} onChange={(event) => setValues({ ...values, workflowFriction: event.target.value })} placeholder="Describe the general process, not a specific patient or case." /><span className="character-count">{values.workflowFriction.length}/800</span></label>
    </div>}

    {step === 3 && <div className="survey-step">
      <div className="survey-heading"><p className="eyebrow">LEV FEATURES</p><h2>What would you actually use?</h2><p>Choose up to three. There are no right answers.</p></div>
      <fieldset><legend>Most useful LEV features <small>Choose up to 3</small></legend><ChoiceGroup options={featureOptions} selected={values.valuableFeatures} maximum={3} onToggle={(value) => toggle("valuableFeatures", value)} /></fieldset>
      <fieldset><legend>Would you be willing to test a future version?</legend><div className="tester-options">{testerInterestOptions.map((option) => <label className={values.testerInterest === option ? "selected" : ""} key={option}><input type="radio" name="testerInterest" value={option} checked={values.testerInterest === option} onChange={() => setValues({ ...values, testerInterest: option, contactEmail: option === "no" ? "" : values.contactEmail })} /><strong>{option === "yes" ? "Yes, contact me" : option === "maybe" ? "Maybe, send an update" : "No, thanks"}</strong><small>{option === "yes" ? "I can try the prototype." : option === "maybe" ? "I want to see what changes first." : "Please save only my survey response."}</small></label>)}</div></fieldset>
      {(values.testerInterest === "yes" || values.testerInterest === "maybe") && <label className="survey-field">Email for a future testing invitation<input type="email" maxLength={180} autoComplete="email" value={values.contactEmail} onChange={(event) => setValues({ ...values, contactEmail: event.target.value })} placeholder="you@example.com" /><small>No newsletter and no sharing with third parties.</small></label>}
      <label className="survey-consent"><input type="checkbox" checked={values.consent} onChange={(event) => setValues({ ...values, consent: event.target.checked })} /><span>I understand this is product feedback, not medical research. LEV may use my response to decide what to build next.</span></label>
      <label className="survey-honeypot" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={values.website} onChange={(event) => setValues({ ...values, website: event.target.value })} /></label>
    </div>}

    {error && <div className="survey-error" role="alert">{error}</div>}
    <div className="survey-actions">{step > 1 ? <button type="button" className="survey-back" onClick={() => { setError(""); setStep((current) => current - 1); }}>← Back</button> : <span />}{step < 3 ? <button type="button" className="survey-next" onClick={next}>Continue →</button> : <button className="survey-next" disabled={submitting}>{submitting ? "Saving response…" : "Submit response"}</button>}</div>
  </form>;
}
