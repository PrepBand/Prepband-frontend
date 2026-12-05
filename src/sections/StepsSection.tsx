const steps = [
  ["01", "Set your goal", "Tell us your exam date and target band for IELTS General Training."],
  ["02", "Take a full mock", "Listening, Reading, Writing and Speaking in one sitting, timed like the real test."],
  ["03", "See your bands", "Get your band estimates and a certificate, then track your progress."],
];

export function StepsSection() {
  return (
    <section className="steps-section">
      <div className="section steps-inner">
        <div className="steps-heading">
          <h2>Start where you are.</h2>
        </div>
        <div className="steps-grid">
          {steps.map(([number, title, description]) => (
            <article className="step-card" key={number}>
              <span className="step-number">{number}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
