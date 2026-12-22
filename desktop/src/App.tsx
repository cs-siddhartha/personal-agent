import "./App.css";

function App() {
  return (
    <main className="container">
      <p className="eyebrow">Desktop client</p>
      <h1>Personal Agent</h1>
      <p>Your agent, a little closer.</p>
      <section className="status" aria-label="Agent connection">
        <h2>Ready for the next step</h2>
        <p>The desktop shell is set up. The Python agent is not connected yet.</p>
      </section>
    </main>
  );
}

export default App;
