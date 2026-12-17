/**
 * Ready-made starting points for the project manager. Each template is a full
 * HTML document plus class-based CSS, so it loads through the same path as an
 * imported page and every rule stays editable in the style manager.
 */

export interface SiteTemplate {
  id: string;
  name: string;
  description: string;
  tag: string;
  accent: string;
  accent2: string;
  html: string;
  css: string;
}

const BASE_RESET = `
*{box-sizing:border-box}
html,body{margin:0;padding:0}
img{max-width:100%;display:block}
a{color:inherit;text-decoration:none}
button{font:inherit}
`;

export const SITE_TEMPLATES: SiteTemplate[] = [
  {
    id: 'saas',
    name: 'Northstar',
    description: 'A crisp SaaS landing page with pricing and a product story.',
    tag: 'Landing',
    accent: '#5b8cff',
    accent2: '#8b5cf6',
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Northstar — Ship with confidence</title>
</head>
<body class="ns-page">
  <header class="ns-nav">
    <a class="ns-brand" href="#top"><span class="ns-mark"></span>Northstar</a>
    <nav class="ns-links">
      <a href="#product">Product</a>
      <a href="#pricing">Pricing</a>
      <a href="#docs">Docs</a>
    </nav>
    <div class="ns-actions">
      <a class="ns-ghost" href="#top">Sign in</a>
      <a class="ns-cta" href="#pricing">Start free</a>
    </div>
  </header>

  <main id="top">
    <section class="ns-hero">
      <div class="ns-badge">New — Insights 2.0 is live</div>
      <h1>Ship product decisions<br><span>with confidence.</span></h1>
      <p class="ns-lead">Northstar turns product signals into a shared roadmap, so your team stops guessing and starts shipping what matters.</p>
      <div class="ns-hero-actions">
        <a class="ns-cta ns-cta--lg" href="#pricing">Start free trial</a>
        <a class="ns-ghost ns-ghost--lg" href="#product">See how it works</a>
      </div>
      <div class="ns-proof">
        <span>Trusted by 4,000+ product teams</span>
        <div class="ns-logos"><span>Acme</span><span>Layers</span><span>Nimbus</span><span>Quill</span></div>
      </div>
      <div class="ns-shot">
        <div class="ns-shot-bar"><i></i><i></i><i></i></div>
        <div class="ns-shot-body">
          <aside class="ns-shot-side"><span></span><span></span><span></span><span></span></aside>
          <div class="ns-shot-main">
            <div class="ns-chart">
              <div class="ns-bar" style="--h:38%"></div>
              <div class="ns-bar" style="--h:62%"></div>
              <div class="ns-bar" style="--h:48%"></div>
              <div class="ns-bar" style="--h:78%"></div>
              <div class="ns-bar" style="--h:56%"></div>
              <div class="ns-bar" style="--h:92%"></div>
              <div class="ns-bar" style="--h:70%"></div>
            </div>
            <div class="ns-shot-cards"><span></span><span></span><span></span></div>
          </div>
        </div>
      </div>
    </section>

    <section class="ns-features" id="product">
      <p class="ns-eyebrow">Why teams switch</p>
      <h2>One place for every decision</h2>
      <div class="ns-grid">
        <article class="ns-card"><div class="ns-icon">◆</div><h3>Signal, not noise</h3><p>Connect support, analytics and sales calls. Northstar groups the feedback that actually repeats.</p></article>
        <article class="ns-card"><div class="ns-icon">◇</div><h3>Roadmaps that stay honest</h3><p>Every card links back to the evidence behind it. Priorities change, and the reasoning travels with them.</p></article>
        <article class="ns-card"><div class="ns-icon">●</div><h3>Launch with a paper trail</h3><p>Release notes, experiments and outcomes live beside the work, so the next decision starts informed.</p></article>
      </div>
    </section>

    <section class="ns-pricing" id="pricing">
      <h2>Simple pricing that scales with you</h2>
      <div class="ns-plans">
        <article class="ns-plan">
          <h3>Starter</h3>
          <p class="ns-price">$0<span>/mo</span></p>
          <p>For small teams finding their footing.</p>
          <ul><li>3 projects</li><li>Unlimited viewers</li><li>Community support</li></ul>
          <a class="ns-ghost" href="#top">Start free</a>
        </article>
        <article class="ns-plan ns-plan--featured">
          <div class="ns-pill">Most popular</div>
          <h3>Growth</h3>
          <p class="ns-price">$24<span>/mo</span></p>
          <p>Everything a product team needs to move.</p>
          <ul><li>Unlimited projects</li><li>Signals & insights</li><li>Priority support</li></ul>
          <a class="ns-cta" href="#top">Start free trial</a>
        </article>
        <article class="ns-plan">
          <h3>Scale</h3>
          <p class="ns-price">$79<span>/mo</span></p>
          <p>Governance and controls for larger orgs.</p>
          <ul><li>SSO & audit log</li><li>Custom workflows</li><li>Dedicated partner</li></ul>
          <a class="ns-ghost" href="#top">Talk to sales</a>
        </article>
      </div>
    </section>

    <section class="ns-quote" id="docs">
      <blockquote>“Northstar gave us the first roadmap our sales, support and engineering teams actually agreed on.”</blockquote>
      <p>Rae Molina — VP Product, Layers</p>
    </section>
  </main>

  <footer class="ns-footer">
    <a class="ns-brand" href="#top"><span class="ns-mark"></span>Northstar</a>
    <p>© 2026 Northstar Labs. All rights reserved.</p>
    <div class="ns-foot-links"><a href="#top">Privacy</a><a href="#top">Terms</a><a href="#top">Status</a></div>
  </footer>
</body>
</html>`,
    css: `${BASE_RESET}
.ns-page{--ink:#0c1226;--muted:#5b6478;--line:#e6e9f2;--blue:#5b8cff;--violet:#8b5cf6;color:var(--ink);background:#f7f9ff;font-family:ui-sans-serif,system-ui,'Segoe UI',sans-serif;line-height:1.55}
.ns-nav{max-width:1120px;margin:0 auto;padding:22px 28px;display:flex;align-items:center;gap:32px}
.ns-brand{display:flex;align-items:center;gap:9px;font-weight:800;letter-spacing:-.02em;font-size:17px}
.ns-mark{width:22px;height:22px;border-radius:7px;background:linear-gradient(135deg,var(--blue),var(--violet));box-shadow:0 6px 16px rgba(91,140,255,.4)}
.ns-links{display:flex;gap:26px;color:var(--muted);font-size:14px}
.ns-links a:hover{color:var(--ink)}
.ns-actions{margin-left:auto;display:flex;align-items:center;gap:10px}
.ns-ghost{display:inline-block;padding:9px 16px;border:1px solid var(--line);border-radius:10px;font-size:14px;font-weight:600;background:#fff}
.ns-cta{display:inline-block;padding:10px 18px;border-radius:10px;background:linear-gradient(135deg,var(--blue),var(--violet));color:#fff;font-size:14px;font-weight:700;box-shadow:0 10px 24px rgba(91,140,255,.3)}
.ns-hero{max-width:960px;margin:0 auto;padding:72px 28px 40px;text-align:center}
.ns-badge{display:inline-block;padding:6px 14px;border-radius:999px;background:#eef2ff;color:#4f6bd8;font-size:12.5px;font-weight:700;letter-spacing:.01em}
.ns-hero h1{font-size:clamp(38px,5.4vw,66px);line-height:1.03;letter-spacing:-.045em;margin:22px 0 20px;font-weight:800}
.ns-hero h1 span{background:linear-gradient(120deg,var(--blue),var(--violet));-webkit-background-clip:text;background-clip:text;color:transparent}
.ns-lead{max-width:600px;margin:0 auto;color:var(--muted);font-size:18px}
.ns-hero-actions{display:flex;justify-content:center;gap:12px;margin:30px 0 18px}
.ns-cta--lg,.ns-ghost--lg{padding:13px 24px;font-size:15px;border-radius:12px}
.ns-proof{margin-top:34px;color:#7b8397;font-size:12.5px}
.ns-logos{display:flex;justify-content:center;gap:34px;margin-top:12px;font-weight:800;color:#a4abbb;font-size:15px;letter-spacing:.03em}
.ns-shot{max-width:960px;margin:52px auto 0;background:#fff;border:1px solid var(--line);border-radius:18px;box-shadow:0 40px 90px rgba(21,31,66,.16);overflow:hidden;text-align:left}
.ns-shot-bar{display:flex;gap:6px;padding:11px 14px;border-bottom:1px solid var(--line);background:#fbfcff}
.ns-shot-bar i{width:9px;height:9px;border-radius:50%;background:#e2e6f0}
.ns-shot-body{display:flex;min-height:300px}
.ns-shot-side{width:150px;border-right:1px solid var(--line);padding:18px 14px;display:flex;flex-direction:column;gap:12px;background:#fbfcff}
.ns-shot-side span{height:9px;border-radius:5px;background:#e9edf7}
.ns-shot-side span:nth-child(2){width:72%}
.ns-shot-main{flex:1;padding:22px}
.ns-chart{display:flex;align-items:flex-end;gap:14px;height:190px;padding:0 8px}
.ns-bar{flex:1;height:var(--h);border-radius:8px 8px 3px 3px;background:linear-gradient(180deg,var(--blue),#a9c1ff)}
.ns-shot-cards{display:flex;gap:12px;margin-top:16px}
.ns-shot-cards span{flex:1;height:56px;border-radius:10px;background:#f1f4fd;border:1px solid var(--line)}
.ns-features{max-width:1120px;margin:0 auto;padding:88px 28px 40px}
.ns-eyebrow{text-align:center;color:#4f6bd8;font-size:12.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;margin:0 0 10px}
.ns-features h2,.ns-pricing h2{text-align:center;font-size:clamp(28px,3.4vw,40px);letter-spacing:-.03em;margin:0 0 34px}
.ns-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.ns-card{background:#fff;border:1px solid var(--line);border-radius:16px;padding:26px}
.ns-icon{width:40px;height:40px;border-radius:11px;display:flex;align-items:center;justify-content:center;background:#eef2ff;color:#4f6bd8;font-size:16px;margin-bottom:16px}
.ns-card h3{margin:0 0 8px;font-size:17px;letter-spacing:-.01em}
.ns-card p{margin:0;color:var(--muted);font-size:14px}
.ns-pricing{max-width:1060px;margin:0 auto;padding:56px 28px 72px}
.ns-plans{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;align-items:start}
.ns-plan{position:relative;background:#fff;border:1px solid var(--line);border-radius:18px;padding:28px 24px}
.ns-plan--featured{border-color:#b9c8ff;box-shadow:0 24px 60px rgba(91,140,255,.18);transform:translateY(-10px)}
.ns-pill{position:absolute;top:-12px;left:24px;padding:4px 12px;border-radius:999px;background:var(--ink);color:#fff;font-size:11px;font-weight:700}
.ns-plan h3{margin:0 0 6px;font-size:16px}
.ns-price{font-size:38px;font-weight:800;letter-spacing:-.04em;margin:0 0 6px}
.ns-price span{font-size:14px;font-weight:600;color:var(--muted)}
.ns-plan>p{color:var(--muted);font-size:13.5px;margin:0 0 18px}
.ns-plan ul{list-style:none;margin:0 0 22px;padding:0;display:grid;gap:9px;font-size:13.5px;color:#3d4557}
.ns-plan li:before{content:'✓';color:var(--blue);font-weight:800;margin-right:9px}
.ns-plan a{display:block;text-align:center}
.ns-quote{max-width:820px;margin:0 auto;padding:24px 28px 96px;text-align:center}
.ns-quote blockquote{margin:0;font-size:clamp(22px,2.6vw,30px);line-height:1.35;letter-spacing:-.02em;font-weight:600}
.ns-quote p{color:var(--muted);font-size:13.5px;margin-top:18px}
.ns-footer{max-width:1120px;margin:0 auto;padding:26px 28px 40px;border-top:1px solid var(--line);display:flex;align-items:center;gap:20px;color:var(--muted);font-size:12.5px}
.ns-footer p{margin:0}
.ns-foot-links{margin-left:auto;display:flex;gap:18px}
@media (max-width:820px){.ns-links{display:none}.ns-grid,.ns-plans{grid-template-columns:1fr}.ns-plan--featured{transform:none}.ns-shot-side{display:none}.ns-footer{flex-wrap:wrap}}`,
  },
  {
    id: 'portfolio',
    name: 'Mira',
    description: 'A minimal design portfolio with a bold project grid.',
    tag: 'Portfolio',
    accent: '#f97316',
    accent2: '#ec4899',
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Mira Sato — Product Designer</title>
</head>
<body class="mi-page">
  <header class="mi-head">
    <a class="mi-brand" href="#top">Mira Sato<span>®</span></a>
    <nav class="mi-nav"><a href="#work">Work</a><a href="#about">About</a><a href="#contact">Contact</a></nav>
    <a class="mi-available" href="#contact"><i></i>Available for work</a>
  </header>

  <main id="top">
    <section class="mi-hero">
      <p class="mi-kicker">Product designer · Amsterdam</p>
      <h1>I make complex products<br>feel <em>inevitable.</em></h1>
      <p class="mi-intro">Ten years of shaping interfaces for fintech, climate and culture. Currently designing calm tools for busy people.</p>
    </section>

    <section class="mi-work" id="work">
      <div class="mi-work-head">
        <h2>Selected work</h2>
        <span>2023 — 2026</span>
      </div>
      <div class="mi-grid">
        <article class="mi-project mi-project--wide">
          <div class="mi-thumb mi-thumb--one"><span class="mi-chip">Fintech</span><div class="mi-thumb-card"><b>Ledger</b><i>Balances, at a glance</i><div class="mi-bars"><span></span><span></span><span></span></div></div></div>
          <div class="mi-project-meta"><h3>Ledger — a calmer money app</h3><span>Product design · 2026</span></div>
        </article>
        <article class="mi-project">
          <div class="mi-thumb mi-thumb--two"><span class="mi-chip">Climate</span><div class="mi-orb"></div></div>
          <div class="mi-project-meta"><h3>Tide — carbon intelligence</h3><span>Research · 2025</span></div>
        </article>
        <article class="mi-project">
          <div class="mi-thumb mi-thumb--three"><span class="mi-chip">Culture</span><div class="mi-type">Aa</div></div>
          <div class="mi-project-meta"><h3>Rift — a reading room</h3><span>Brand · 2024</span></div>
        </article>
        <article class="mi-project mi-project--wide">
          <div class="mi-thumb mi-thumb--four"><span class="mi-chip">SaaS</span><div class="mi-panel"><span></span><span></span><span></span><span></span></div></div>
          <div class="mi-project-meta"><h3>Orbit — team operating system</h3><span>Design system · 2023</span></div>
        </article>
      </div>
    </section>

    <section class="mi-about" id="about">
      <div>
        <h2>Small team energy,<br>senior craft.</h2>
      </div>
      <div class="mi-about-copy">
        <p>I partner with founders and product teams from first sketch to shipped release. My work sits where research, interaction and visual design meet.</p>
        <p>Before going independent I led design at Studio North and built the design system behind three products used by two million people.</p>
        <ul class="mi-services"><li>Product strategy</li><li>Interaction design</li><li>Design systems</li><li>Prototyping</li></ul>
      </div>
    </section>

    <section class="mi-contact" id="contact">
      <p>Have a project in mind?</p>
      <a href="mailto:hello@mirasato.design">hello@mirasato.design</a>
      <div class="mi-socials"><a href="#top">Dribbble</a><a href="#top">LinkedIn</a><a href="#top">Read.cv</a></div>
    </section>
  </main>

  <footer class="mi-foot"><span>© 2026 Mira Sato</span><span>Designed in Amsterdam</span></footer>
</body>
</html>`,
    css: `${BASE_RESET}
.mi-page{--ink:#171512;--muted:#7a756d;--paper:#f7f4ee;--line:#e4dfd5;color:var(--ink);background:var(--paper);font-family:ui-sans-serif,system-ui,'Segoe UI',sans-serif;line-height:1.55}
.mi-head{max-width:1180px;margin:0 auto;padding:26px 32px;display:flex;align-items:center;gap:40px}
.mi-brand{font-size:20px;font-weight:700;letter-spacing:-.03em}
.mi-brand span{font-size:11px;vertical-align:super;color:var(--muted)}
.mi-nav{display:flex;gap:26px;color:var(--muted);font-size:14px}
.mi-nav a:hover{color:var(--ink)}
.mi-available{margin-left:auto;display:flex;align-items:center;gap:8px;font-size:12.5px;padding:8px 14px;border:1px solid var(--line);border-radius:999px;background:#fff}
.mi-available i{width:7px;height:7px;border-radius:50%;background:#22c55e}
.mi-hero{max-width:1180px;margin:0 auto;padding:70px 32px 64px}
.mi-kicker{color:var(--muted);font-size:13px;letter-spacing:.08em;text-transform:uppercase;margin:0 0 20px}
.mi-hero h1{font-size:clamp(44px,7vw,88px);line-height:.98;letter-spacing:-.055em;margin:0 0 26px;font-weight:650}
.mi-hero h1 em{font-family:Georgia,serif;font-weight:400;color:#c2410c}
.mi-intro{max-width:470px;margin:0;color:var(--muted);font-size:17px}
.mi-work{max-width:1180px;margin:0 auto;padding:30px 32px 70px}
.mi-work-head{display:flex;align-items:baseline;justify-content:space-between;border-top:1px solid var(--line);padding-top:26px;margin-bottom:26px}
.mi-work-head h2{font-size:15px;margin:0;letter-spacing:.08em;text-transform:uppercase}
.mi-work-head span{color:var(--muted);font-size:12.5px}
.mi-grid{display:grid;grid-template-columns:1fr 1fr;gap:28px 24px}
.mi-project--wide{grid-column:1 / -1}
.mi-thumb{position:relative;height:340px;border-radius:16px;overflow:hidden;display:flex;align-items:center;justify-content:center;transition:transform .25s ease}
.mi-project:hover .mi-thumb{transform:translateY(-4px)}
.mi-project--wide .mi-thumb{height:400px}
.mi-thumb--one{background:linear-gradient(135deg,#dbeafe,#93c5fd)}
.mi-thumb--two{background:linear-gradient(135deg,#022c22,#065f46)}
.mi-thumb--three{background:linear-gradient(135deg,#fde68a,#f59e0b)}
.mi-thumb--four{background:linear-gradient(135deg,#ede9fe,#a78bfa)}
.mi-chip{position:absolute;top:16px;left:16px;padding:5px 11px;border-radius:999px;background:rgba(255,255,255,.78);font-size:11px;font-weight:700;letter-spacing:.02em;backdrop-filter:blur(6px)}
.mi-thumb-card{width:250px;background:#fff;border-radius:14px;padding:20px;box-shadow:0 24px 60px rgba(15,23,42,.18)}
.mi-thumb-card b{display:block;font-size:15px}
.mi-thumb-card i{display:block;color:#94a3b8;font-size:11.5px;font-style:normal;margin-bottom:18px}
.mi-bars{display:flex;align-items:flex-end;gap:8px;height:84px}
.mi-bars span{flex:1;border-radius:5px 5px 2px 2px;background:#bfdbfe}
.mi-bars span:nth-child(2){height:70%;background:#60a5fa}
.mi-bars span:nth-child(3){height:45%;background:#3b82f6}
.mi-orb{width:150px;height:150px;border-radius:50%;background:radial-gradient(circle at 32% 28%,#6ee7b7,#065f46 70%);box-shadow:0 0 80px rgba(110,231,183,.45)}
.mi-type{font-family:Georgia,serif;font-size:120px;color:#78350f;letter-spacing:-.08em}
.mi-panel{width:280px;background:rgba(255,255,255,.9);border-radius:14px;padding:18px;display:grid;grid-template-columns:1fr 1fr;gap:10px;box-shadow:0 24px 60px rgba(49,20,110,.22)}
.mi-panel span{height:52px;border-radius:8px;background:#ede9fe}
.mi-panel span:nth-child(2){background:#ddd6fe}
.mi-panel span:nth-child(3){grid-column:1 / -1;background:#c4b5fd}
.mi-panel span:nth-child(4){display:none}
.mi-project-meta{display:flex;align-items:baseline;justify-content:space-between;gap:16px;padding-top:12px}
.mi-project-meta h3{margin:0;font-size:16px;font-weight:650;letter-spacing:-.01em}
.mi-project-meta span{color:var(--muted);font-size:12px;white-space:nowrap}
.mi-about{max-width:1180px;margin:0 auto;padding:70px 32px;border-top:1px solid var(--line);display:grid;grid-template-columns:1fr 1fr;gap:48px}
.mi-about h2{font-size:clamp(30px,4vw,48px);line-height:1.02;letter-spacing:-.04em;margin:0}
.mi-about-copy p{color:var(--muted);font-size:15px;margin:0 0 16px}
.mi-services{list-style:none;padding:0;margin:26px 0 0;display:grid;grid-template-columns:1fr 1fr;gap:10px;font-size:13.5px}
.mi-services li:before{content:'—';color:#c2410c;margin-right:8px}
.mi-contact{max-width:1180px;margin:0 auto;padding:70px 32px 80px;text-align:center}
.mi-contact p{color:var(--muted);font-size:13px;letter-spacing:.08em;text-transform:uppercase}
.mi-contact a[href^="mailto"]{display:inline-block;font-size:clamp(26px,4.4vw,54px);letter-spacing:-.04em;font-weight:650;border-bottom:3px solid #c2410c;line-height:1.2;margin-top:8px}
.mi-socials{display:flex;justify-content:center;gap:24px;margin-top:32px;color:var(--muted);font-size:13px}
.mi-foot{max-width:1180px;margin:0 auto;padding:24px 32px 40px;border-top:1px solid var(--line);display:flex;justify-content:space-between;color:var(--muted);font-size:12px}
@media (max-width:760px){.mi-nav{display:none}.mi-grid{grid-template-columns:1fr}.mi-about{grid-template-columns:1fr;gap:24px}.mi-available{margin-left:auto}.mi-thumb{height:240px}.mi-project--wide .mi-thumb{height:260px}}`,
  },
  {
    id: 'journal',
    name: 'Fieldnotes',
    description: 'A warm editorial blog with a featured story and archive.',
    tag: 'Editorial',
    accent: '#16a34a',
    accent2: '#0d9488',
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Fieldnotes — notes on making things</title>
</head>
<body class="fn-page">
  <header class="fn-head">
    <a class="fn-brand" href="#top">Fieldnotes</a>
    <div class="fn-head-right">
      <nav class="fn-nav"><a href="#latest">Essays</a><a href="#latest">Fieldwork</a><a href="#about">About</a></nav>
      <a class="fn-sub" href="#subscribe">Subscribe</a>
    </div>
  </header>

  <main id="top">
    <section class="fn-intro">
      <p class="fn-kicker">A working notebook</p>
      <h1>Notes on making things<br>that last.</h1>
      <p>Essays about design, tools and the slow business of building useful things. Published whenever there is something worth saying.</p>
    </section>

    <section class="fn-feature">
      <div class="fn-feature-art"><span>ISSUE 14</span><div class="fn-rings"></div></div>
      <div class="fn-feature-copy">
        <p class="fn-meta">Essay · 12 min read</p>
        <h2>The case for a smaller toolbox</h2>
        <p>Most teams do not need another tool. They need fewer edges between the ones they already have. A field guide to subtraction.</p>
        <a class="fn-link" href="#latest">Read the essay <span>→</span></a>
      </div>
    </section>

    <section class="fn-latest" id="latest">
      <div class="fn-section-head"><h2>Latest</h2><a href="#archive">Full archive →</a></div>
      <div class="fn-list">
        <article class="fn-item"><span class="fn-num">01</span><div><p class="fn-meta">Craft · Nov 2026</p><h3><a href="#latest">Designing for the second visit</a></h3><p>Why the return trip matters more than the first impression, and how to rehearse for it.</p></div><span class="fn-arrow">→</span></article>
        <article class="fn-item"><span class="fn-num">02</span><div><p class="fn-meta">Tools · Oct 2026</p><h3><a href="#latest">A quiet argument for local-first</a></h3><p>Software that keeps working when the network does not. Notes from a year offline.</p></div><span class="fn-arrow">→</span></article>
        <article class="fn-item"><span class="fn-num">03</span><div><p class="fn-meta">Process · Sep 2026</p><h3><a href="#latest">The prototype nobody asked for</a></h3><p>On making the thing before you can justify it, and knowing when to stop.</p></div><span class="fn-arrow">→</span></article>
        <article class="fn-item"><span class="fn-num">04</span><div><p class="fn-meta">Interview · Aug 2026</p><h3><a href="#latest">Twenty years of one workshop</a></h3><p>A conversation with a furniture maker about repetition, repair and patience.</p></div><span class="fn-arrow">→</span></article>
      </div>
    </section>

    <section class="fn-subscribe" id="subscribe">
      <div><h2>One good letter, occasionally.</h2><p>New essays and fieldwork notes, delivered when they are ready. No schedule, no filler.</p></div>
      <form class="fn-form"><input type="email" placeholder="you@example.com" aria-label="Email address"><button type="submit">Subscribe</button></form>
    </section>

    <section class="fn-about" id="about">
      <p>Fieldnotes is written by <strong>Sam Okafor</strong>, an independent designer and toolmaker in Lisbon. It is built with plain HTML, a text editor and a lot of coffee.</p>
      <div class="fn-tags"><span>Design</span><span>Tools</span><span>Workshops</span><span>Reading</span></div>
    </section>
  </main>

  <footer class="fn-foot"><span>Fieldnotes © 2026</span><div><a href="#top">RSS</a><a href="#top">Email</a><a href="#top">Archive</a></div></footer>
</body>
</html>`,
    css: `${BASE_RESET}
.fn-page{--ink:#1c211c;--muted:#6b746a;--paper:#fbfaf6;--line:#e4e2d8;--green:#166534;color:var(--ink);background:var(--paper);font-family:Georgia,'Times New Roman',serif;line-height:1.6}
.fn-head{max-width:1040px;margin:0 auto;padding:28px 28px 22px;display:flex;align-items:center;border-bottom:1px solid var(--line)}
.fn-brand{font-size:22px;font-weight:700;letter-spacing:-.02em;font-family:ui-sans-serif,system-ui,sans-serif}
.fn-head-right{margin-left:auto;display:flex;align-items:center;gap:26px}
.fn-nav{display:flex;gap:22px;font-family:ui-sans-serif,system-ui,sans-serif;font-size:13px;color:var(--muted)}
.fn-sub{font-family:ui-sans-serif,system-ui,sans-serif;font-size:12px;font-weight:600;padding:8px 14px;border:1px solid var(--ink);border-radius:999px}
.fn-intro{max-width:1040px;margin:0 auto;padding:80px 28px 56px}
.fn-kicker{font-family:ui-sans-serif,system-ui,sans-serif;font-size:11.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--green);margin:0 0 18px}
.fn-intro h1{font-size:clamp(42px,6.4vw,76px);line-height:1;letter-spacing:-.045em;margin:0 0 24px;font-weight:500}
.fn-intro>p:last-child{max-width:520px;color:var(--muted);font-size:17px;margin:0}
.fn-feature{max-width:1040px;margin:0 auto;padding:0 28px 70px;display:grid;grid-template-columns:1.05fr .95fr;gap:40px;align-items:center}
.fn-feature-art{position:relative;height:380px;border-radius:6px;background:linear-gradient(150deg,#0f3d2e,#166534 55%,#4ade80);overflow:hidden;display:flex;align-items:center;justify-content:center}
.fn-feature-art>span{position:absolute;top:20px;left:22px;font-family:ui-sans-serif,system-ui,sans-serif;font-size:10.5px;letter-spacing:.18em;color:#bbf7d0}
.fn-rings{width:190px;height:190px;border-radius:50%;border:1px solid rgba(255,255,255,.45);box-shadow:0 0 0 40px rgba(255,255,255,.08),0 0 0 80px rgba(255,255,255,.05),0 0 0 120px rgba(255,255,255,.03)}
.fn-feature-copy .fn-meta{font-family:ui-sans-serif,system-ui,sans-serif;font-size:11.5px;letter-spacing:.09em;text-transform:uppercase;color:var(--muted);margin:0 0 14px}
.fn-feature-copy h2{font-size:clamp(28px,3.4vw,40px);line-height:1.08;letter-spacing:-.03em;margin:0 0 16px;font-weight:500}
.fn-feature-copy>p{color:var(--muted);font-size:15.5px;margin:0 0 24px}
.fn-link{font-family:ui-sans-serif,system-ui,sans-serif;font-size:13px;font-weight:600;border-bottom:1px solid var(--ink);padding-bottom:2px}
.fn-link span{margin-left:6px}
.fn-latest{max-width:1040px;margin:0 auto;padding:48px 28px 20px;border-top:1px solid var(--line)}
.fn-section-head{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:14px}
.fn-section-head h2{font-family:ui-sans-serif,system-ui,sans-serif;font-size:12px;letter-spacing:.14em;text-transform:uppercase;margin:0}
.fn-section-head a{font-family:ui-sans-serif,system-ui,sans-serif;font-size:12px;color:var(--muted)}
.fn-item{display:flex;align-items:flex-start;gap:26px;padding:26px 0;border-top:1px solid var(--line)}
.fn-num{font-family:ui-sans-serif,system-ui,sans-serif;font-size:11px;color:#a3a89f;padding-top:5px;width:24px}
.fn-item>div{flex:1}
.fn-item .fn-meta{font-family:ui-sans-serif,system-ui,sans-serif;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:0 0 7px}
.fn-item h3{margin:0 0 6px;font-size:23px;font-weight:500;letter-spacing:-.02em;line-height:1.2}
.fn-item h3 a:hover{color:var(--green)}
.fn-item p:not(.fn-meta){margin:0;color:var(--muted);font-size:14.5px;max-width:560px}
.fn-arrow{color:var(--muted);font-size:17px;padding-top:6px;transition:transform .2s}
.fn-item:hover .fn-arrow{transform:translateX(4px);color:var(--green)}
.fn-subscribe{max-width:1040px;margin:40px auto 0;padding:46px 40px;background:#0f3d2e;color:#ecfdf5;border-radius:8px;display:grid;grid-template-columns:1.1fr .9fr;gap:30px;align-items:center}
.fn-subscribe h2{font-size:30px;line-height:1.1;letter-spacing:-.03em;margin:0 0 10px;font-weight:500}
.fn-subscribe p{margin:0;color:#a7d7bd;font-size:13.5px}
.fn-form{display:flex;gap:8px;font-family:ui-sans-serif,system-ui,sans-serif}
.fn-form input{flex:1;min-width:0;padding:12px 14px;border-radius:6px;border:1px solid #2f6b50;background:#0b2f23;color:#ecfdf5;font-size:13px}
.fn-form button{padding:12px 18px;border:0;border-radius:6px;background:#ecfdf5;color:#0f3d2e;font-weight:700;font-size:13px;cursor:pointer}
.fn-about{max-width:1040px;margin:0 auto;padding:60px 28px;display:flex;gap:40px;align-items:flex-start;border-bottom:1px solid var(--line)}
.fn-about>p{flex:1;margin:0;max-width:540px;color:var(--muted);font-size:15px}
.fn-about strong{color:var(--ink)}
.fn-tags{display:flex;flex-wrap:wrap;gap:8px;font-family:ui-sans-serif,system-ui,sans-serif}
.fn-tags span{padding:5px 11px;border:1px solid var(--line);border-radius:999px;font-size:11.5px;color:var(--muted)}
.fn-foot{max-width:1040px;margin:0 auto;padding:24px 28px 42px;display:flex;justify-content:space-between;font-family:ui-sans-serif,system-ui,sans-serif;font-size:11.5px;color:var(--muted)}
.fn-foot div{display:flex;gap:18px}
@media (max-width:760px){.fn-nav{display:none}.fn-feature,.fn-subscribe{grid-template-columns:1fr}.fn-feature-art{height:260px}.fn-about{flex-direction:column;gap:20px}}`,
  },
  {
    id: 'studio',
    name: 'Atelier',
    description: 'A bold agency site with oversized type and services.',
    tag: 'Agency',
    accent: '#e8b04b',
    accent2: '#ff5a1f',
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Atelier — independent design studio</title>
</head>
<body class="at-page">
  <div class="at-shell">
    <header class="at-head">
      <a class="at-brand" href="#top">Atelier<span>↗</span></a>
      <nav class="at-nav"><a href="#work">Work</a><a href="#services">Services</a><a href="#contact">Contact</a></nav>
      <a class="at-start" href="#contact">Start a project</a>
    </header>

    <main id="top">
      <section class="at-hero">
        <div class="at-hero-top"><span>Independent design studio</span><span>Est. 2014 · Lisbon</span></div>
        <h1>We build brands<br>with <span class="at-outline">teeth.</span></h1>
        <div class="at-hero-bottom">
          <p>Identity, digital and campaign work for companies that would rather be remembered than liked.</p>
          <a class="at-round" href="#work">See the work <span>↓</span></a>
        </div>
      </section>

      <section class="at-marquee"><div><span>Strategy</span><b>✳</b><span>Identity</span><b>✳</b><span>Digital</span><b>✳</b><span>Campaigns</span><b>✳</b></div></section>

      <section class="at-work" id="work">
        <div class="at-section-head"><h2>Selected work</h2><span>04 projects</span></div>
        <div class="at-projects">
          <article class="at-project">
            <div class="at-card at-card--a"><span>HARBOUR</span><i>Maritime logistics, rebranded</i></div>
            <div class="at-row"><h3>Harbour</h3><p>Brand · Web</p><span>2026</span></div>
          </article>
          <article class="at-project">
            <div class="at-card at-card--b"><div class="at-big">M</div><i>Modern menswear</i></div>
            <div class="at-row"><h3>Meridian</h3><p>Identity · Packaging</p><span>2025</span></div>
          </article>
          <article class="at-project">
            <div class="at-card at-card--c"><span>SOUND / 88</span><i>A festival that behaves like a record</i></div>
            <div class="at-row"><h3>Sound 88</h3><p>Campaign · Digital</p><span>2025</span></div>
          </article>
          <article class="at-project">
            <div class="at-card at-card--d"><div class="at-grid-lines"></div><i>Financial clarity</i></div>
            <div class="at-row"><h3>Ledger</h3><p>Product · Identity</p><span>2024</span></div>
          </article>
        </div>
      </section>

      <section class="at-services" id="services">
        <h2>What we do</h2>
        <div class="at-service-grid">
          <article><span>01</span><h3>Strategy</h3><p>Positioning, naming, audience research and the uncomfortable questions.</p></article>
          <article><span>02</span><h3>Identity</h3><p>Logotypes, systems, art direction and the guidelines that keep them alive.</p></article>
          <article><span>03</span><h3>Digital</h3><p>Sites, products and prototypes built with care, not just shipped.</p></article>
          <article><span>04</span><h3>Campaigns</h3><p>Launches, films and out-of-home work that earns a second look.</p></article>
        </div>
      </section>

      <section class="at-contact" id="contact">
        <p>New business</p>
        <a href="mailto:hello@atelier.studio">hello@atelier.studio</a>
        <div class="at-contact-meta"><span>Lisbon · London</span><span>+351 21 000 0000</span><span>Instagram</span></div>
      </section>
    </main>

    <footer class="at-foot"><span>© 2026 Atelier Studio</span><span>Built with stubbornness</span></footer>
  </div>
</body>
</html>`,
    css: `${BASE_RESET}
.at-page{--ink:#111;--paper:#f2f0e9;--orange:#ff5a1f;--line:#d8d4c8;color:var(--ink);background:var(--paper);font-family:ui-sans-serif,system-ui,'Segoe UI',sans-serif;line-height:1.5}
.at-shell{max-width:1240px;margin:0 auto;padding:0 30px}
.at-head{display:flex;align-items:center;gap:36px;padding:24px 0;border-bottom:1px solid var(--line)}
.at-brand{font-size:21px;font-weight:800;letter-spacing:-.04em;display:flex;align-items:center;gap:3px}
.at-brand span{color:var(--orange);font-size:14px}
.at-nav{display:flex;gap:26px;font-size:13.5px;color:#55524a}
.at-nav a:hover{color:var(--ink)}
.at-start{margin-left:auto;background:var(--ink);color:var(--paper);padding:10px 16px;border-radius:999px;font-size:12.5px;font-weight:600}
.at-hero{padding:64px 0 40px}
.at-hero-top{display:flex;justify-content:space-between;color:#6f6a5f;font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;margin-bottom:38px}
.at-hero h1{font-size:clamp(56px,10.4vw,142px);line-height:.86;letter-spacing:-.065em;margin:0;font-weight:800}
.at-outline{color:transparent;-webkit-text-stroke:2px var(--ink);text-stroke:2px var(--ink)}
.at-hero-bottom{display:flex;align-items:flex-end;justify-content:space-between;gap:30px;margin-top:38px}
.at-hero-bottom p{max-width:430px;margin:0;font-size:15.5px;color:#4c4840}
.at-round{display:flex;align-items:center;gap:10px;width:132px;height:132px;border-radius:50%;border:1px solid var(--ink);justify-content:center;font-size:13px;font-weight:600;flex-direction:column;transition:background .2s,color .2s}
.at-round:hover{background:var(--ink);color:var(--paper)}
.at-round span{font-size:18px}
.at-marquee{border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:14px 0;overflow:hidden;margin:20px 0 0}
.at-marquee div{display:flex;gap:30px;align-items:center;font-size:13px;letter-spacing:.12em;text-transform:uppercase;white-space:nowrap;color:#3f3c35}
.at-marquee b{color:var(--orange);font-size:15px}
.at-work{padding:70px 0 20px}
.at-section-head{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:26px}
.at-section-head h2{font-size:13px;letter-spacing:.12em;text-transform:uppercase;margin:0}
.at-section-head span{font-size:12px;color:#6f6a5f}
.at-projects{display:grid;grid-template-columns:1fr 1fr;gap:22px}
.at-project{cursor:pointer}
.at-card{position:relative;height:330px;border-radius:10px;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;padding:24px;transition:transform .25s ease}
.at-project:hover .at-card{transform:translateY(-4px)}
.at-card span{font-size:13px;letter-spacing:.1em}
.at-card i{font-style:normal;font-size:12.5px;color:rgba(255,255,255,.74);position:relative;z-index:1}
.at-card--a{background:linear-gradient(145deg,#123047,#1d5a7a 60%,#3aa0c9);color:#fff}
.at-card--a span{position:relative;z-index:1}
.at-card--b{background:#e6e1d4;display:flex;align-items:center;justify-content:center}
.at-card--b i{position:absolute;bottom:24px;left:24px;color:#5d584c}
.at-big{font-size:190px;font-weight:900;letter-spacing:-.08em;color:#161514;line-height:1}
.at-card--c{background:var(--orange);color:#1b0c04}
.at-card--c span{font-size:52px;font-weight:900;letter-spacing:-.05em}
.at-card--c i{color:#4a1a08}
.at-card--d{background:#151515;color:#fff;align-items:center;justify-content:center}
.at-grid-lines{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.09) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.09) 1px,transparent 1px);background-size:34px 34px}
.at-card--d:after{content:'LEDGER';position:relative;font-size:46px;font-weight:800;letter-spacing:-.04em;border:1px solid rgba(255,255,255,.35);padding:8px 20px}
.at-card--d i{display:none}
.at-row{display:flex;align-items:baseline;gap:14px;padding:12px 2px 0}
.at-row h3{margin:0;font-size:16px;letter-spacing:-.01em}
.at-row p{margin:0;color:#6f6a5f;font-size:12.5px;flex:1}
.at-row span{font-size:12px;color:#6f6a5f}
.at-services{padding:80px 0 70px;border-top:1px solid var(--line);margin-top:56px}
.at-services>h2{font-size:clamp(30px,4.4vw,52px);letter-spacing:-.04em;margin:0 0 32px;font-weight:800}
.at-service-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:var(--line);border:1px solid var(--line)}
.at-service-grid article{background:var(--paper);padding:24px 20px}
.at-service-grid span{font-size:11px;color:var(--orange);font-weight:700}
.at-service-grid h3{margin:26px 0 8px;font-size:17px}
.at-service-grid p{margin:0;color:#6f6a5f;font-size:13px}
.at-contact{padding:80px 0;text-align:center;border-top:1px solid var(--line)}
.at-contact p{margin:0 0 12px;font-size:11.5px;letter-spacing:.16em;text-transform:uppercase;color:#6f6a5f}
.at-contact a[href^="mailto"]{font-size:clamp(28px,5.2vw,68px);font-weight:800;letter-spacing:-.04em;border-bottom:3px solid var(--orange);line-height:1.18}
.at-contact-meta{display:flex;justify-content:center;gap:34px;margin-top:38px;font-size:12px;color:#6f6a5f}
.at-foot{display:flex;justify-content:space-between;padding:22px 0 36px;border-top:1px solid var(--line);font-size:11.5px;color:#6f6a5f}
@media (max-width:820px){.at-hero h1{font-size:clamp(48px,13vw,96px)}.at-nav{display:none}.at-start{margin-left:auto}.at-projects{grid-template-columns:1fr}.at-service-grid{grid-template-columns:1fr 1fr}.at-hero-bottom{flex-direction:column;align-items:flex-start}.at-round{width:96px;height:96px}}`,
  },
];

export function templateById(id: string): SiteTemplate | undefined {
  return SITE_TEMPLATES.find((template) => template.id === id);
}
