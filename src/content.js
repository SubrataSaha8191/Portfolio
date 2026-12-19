// Every claim here comes from a repository README, a project document, or Subrata directly.
export const site = { name: 'Subrata Saha', email: 'subratasaha8191@gmail.com', github: 'https://github.com/SubrataSaha8191', linkedin: 'https://www.linkedin.com/in/subrata-saha-568a9835a', school: 'RCC Institute of Information Technology' };
export const projects = [
  {
    id: 'voyager',
    line: 'It knows which roads are safe, and who is lying to you on them.',
    n: '01',
    title: 'Voyager',
    kicker: 'Applied ML for tourism intelligence',
    status: 'Hult Prize project · in development',
    summary:
      'An AI tourism platform that predicts destination safety, flags likely scams and redistributes demand away from overcrowded places, built for the Hult Prize.',
    approach: [
      'Three serialized models live in trained_models/: tourism_safety, tourism_demand and scam_detection (pickle artefacts).',
      'A FastAPI AI service sits beside a Node/Express API layer, sharing JWT auth, with MongoDB Atlas as the store.',
      'A conversational layer uses a local Ollama model with retrieval over MongoDB context, and a rule-based fallback when the LLM is offline.',
      'External signals (weather, traffic, routing) feed the models; spatial clustering and data processing prepare the inputs.',
    ],
    stack: ['Python', 'FastAPI', 'scikit-learn', 'XGBoost / Random Forest', 'Ollama', 'RAG', 'Node.js', 'Express', 'MongoDB Atlas', 'React'],
    role: 'Contributor on the ML and data side: models, processing and experimentation.', // CONFIRMED
    note: 'The repository is a fork of the team project, and the project doc describes it as transitioning toward production. No performance numbers are published here because none are documented.',
    links: [
      { label: 'Repository', href: 'https://github.com/SubrataSaha8191/Voyeger_2026' },
      { label: 'Live', href: 'https://voyeger-2026.vercel.app' },
    ],
    img: '/work/voyager.webp',
    tags: ['ML', 'Geospatial', 'RAG'],
  },
  {
    id: 'omen',
    line: 'He speaks. The machine plans. When the plan breaks, it writes another.',
    n: '02',
    title: 'OMEN',
    kicker: 'A terminal agent for Linux',
    status: 'Repository · documented capabilities',
    summary:
      'A Rust agent that turns natural language into execution plans on a Linux workstation: scaffolding projects, inspecting the system, and automating repetitive command-line work.',
    approach: [
      'Plans multi-step tasks (create structure, write files, install dependencies, run servers) and, on a failed build, captures the error and re-plans up to two times before aborting.',
      'Slash-commands expose system telemetry (/diagnose), git and docker inspection, a background task manager, web search and page fetch with citations.',
      'Desktop control through standard Linux tools: window management, clipboard, notifications, media via MPRIS.',
      'Macro learning from command history, persistent multi-session conversations, and voice input transcribed with Whisper.',
    ],
    stack: ['Rust', 'Linux', 'LLM tool calling', 'Whisper', 'systemd', 'Docker'],
    role: 'Author.',
    note: 'Features listed are the ones the README documents. This page does not state benchmarks or user counts.',
    links: [{ label: 'Repository', href: 'https://github.com/SubrataSaha8191/OMEN-Terminal-Agent' }],
    img: '/work/omen.webp',
    tags: ['Agents', 'Rust', 'Linux'],
  },
  {
    id: 'eventqr',
    line: 'A gate that knows every guest by their seal.',
    n: '03',
    title: 'EventQRApp',
    kicker: 'Internship · backend & application work',
    status: 'Internship project · deployed',
    summary:
      'A platform for QR-based event invitations, RSVP and entry, built during an internship. My part was backend engineering and application development around invitations, verification and messaging.',
    approach: [
      'Node.js + Express APIs on MongoDB Atlas, with authentication and verification workflows.',
      'QR-based invitation generation and validation.',
      'Email and WhatsApp integrations for delivering invitations.',
      'API development and testing, plus experiments with agentic AI workflows.',
    ],
    stack: ['Node.js', 'Express', 'MongoDB Atlas', 'REST APIs', 'Postman', 'Next.js (frontend repo)'],
    role: 'Intern: contributed to backend and application development. The platform was a team effort.',
    note: 'Deployed frontend links to a separate hosted backend. Contribution is scoped to the areas listed above.',
    links: [
      { label: 'Frontend repo', href: 'https://github.com/SubrataSaha8191/LGPSM-frontend' },
      { label: 'Live', href: 'https://eventqrapp.com' },
    ],
    img: '/work/eventqr.webp',
    tags: ['Backend', 'Auth', 'Integrations'],
  },
  {
    id: 'facelock',
    line: 'It opens for one face only. It has never opened for me.',
    n: '04',
    title: 'FaceLock',
    kicker: 'Face unlock for Linux, plus an SDK',
    status: 'Repository · Linux stable, Windows early',
    summary:
      'Face authentication for the Linux desktop: lock screen, sudo and protected apps, enrolled by slowly turning your head so it works off-axis and in dim light. A small Python SDK lets other apps ask "is this the owner?".',
    approach: [
      'Detection with YuNet and recognition with SFace embeddings, with low-light enhancement and quality checks.',
      'Guided nine-direction enrolment; an unlock attempt watches the camera for a few seconds and succeeds as soon as it is confident.',
      'PAM integration for sudo, GDM and LightDM, and a launcher gate that fails closed to a passphrase.',
      'Face data stays on-device and is encrypted at rest. Includes a dashboard and a test suite.',
    ],
    stack: ['Python', 'OpenCV (YuNet, SFace)', 'PAM', 'systemd', 'Linux'],
    role: 'Author.',
    note: 'Documented limits: the app gate guards launching an app, not a window already open; Windows sign-in is not implemented and was tested under Wine only.',
    links: [{ label: 'Repository', href: 'https://github.com/SubrataSaha8191/FaceLock' }],
    img: null,
    tags: ['Systems', 'CV', 'Security'],
  },
  {
    id: 'agni',
    line: 'From orbit, every fire looks the same. This one learned to tell the furnace from the forest.',
    n: '05',
    title: 'Agni Drishti',
    kicker: 'Thermal-source intelligence dashboard',
    status: 'Smart India Hackathon · frontend deployed',
    summary:
      'A geospatial dashboard for separating persistent industrial heat sources (flares, refineries) from transient fires, built for the Smart India Hackathon.',
    approach: [
      'The frontend renders outputs of backend pipelines: FIRMS monitoring, VNF processing, thermal fingerprinting and classification.',
      'Map, filters, lists and detail views behave as one synchronised workspace; uncertainty and missing evidence are shown explicitly rather than hidden.',
      'The data-science approach combines satellite observations (NASA FIRMS / VIIRS) with spatio-temporal persistence filtering.',
    ],
    stack: ['React', 'TypeScript', 'Vite', 'Leaflet', 'Recharts', 'FastAPI (backend)', 'NASA FIRMS / VIIRS'],
    role: 'Hackathon team member; this repository is the frontend.', // CONFIRMED
    note: 'The backend lives in a separate repository and is not part of this one.',
    links: [
      { label: 'Frontend repo', href: 'https://github.com/SubrataSaha8191/AgniDristi_Frontend' },
      { label: 'Live', href: 'https://agni-dristi-frontend.vercel.app/' },
    ],
    img: '/work/agni.webp',
    tags: ['Geospatial', 'Thermal', 'Dashboard'],
  },
  {
    id: 'chainflow',
    line: 'They talk. It listens, and turns the talk into work.',
    n: '06',
    title: 'ChainFlow',
    kicker: 'Meeting-to-workflow automation',
    status: 'Hackathon-style project · deployed',
    summary:
      'A workflow tool that turns meeting audio into transcripts, minutes and downstream actions, with retrieval over what was said.',
    approach: [
      'The FastAPI server has route modules for transcription (faster-whisper), minutes-of-meeting generation, RAG over transcripts, and email, Slack and Drive integrations.',
      'Firebase handles auth and storage; the client is React + TypeScript on Vite.',
    ],
    stack: ['FastAPI', 'faster-whisper', 'RAG', 'Firebase', 'React', 'TypeScript', 'Vite'],
    role: 'Contributor. The repository is a fork of a team project along with my contributions.', // CONFIRMED
    note: 'The repository has no README, so this summary is drawn from its code structure and dependencies only.',
    links: [
      { label: 'Repository', href: 'https://github.com/SubrataSaha8191/ShowcaseX_ChainFlow' },
      { label: 'Live', href: 'https://showcase-x-chain-flow.vercel.app/' },
    ],
    img: '/work/chainflow.webp',
    tags: ['Agents', 'Speech', 'Workflow'],
  },
  {
    id: 'webguard',
    line: 'It can spot a false face on an honest page. I try not to take that personally.',
    n: '07',
    title: 'WEBGuard',
    kicker: 'Phishing detection with ML and vision',
    status: 'Deployed · extension + API + dashboard',
    summary:
      'A phishing detector that combines URL feature analysis with visual inspection of the page, shipped as an API, a dashboard and a Chrome extension.',
    approach: [
      'URL-based features go through a classical ML model; page screenshots are inspected by a deep-learning vision model.',
      'Verdicts are tri-level: SAFE, SUSPICIOUS or MALICIOUS.',
      'FastAPI backend (PyTorch, scikit-learn, OpenCV), React dashboard, Dockerised.',
    ],
    stack: ['Python', 'PyTorch', 'scikit-learn', 'OpenCV', 'FastAPI', 'React', 'Chrome Extension', 'Docker'],
    role: 'Author.',
    metric: { value: '≈0.88', label: 'accuracy (0.8798) in an earlier evaluation' },
    note: 'The 0.8798 figure comes from one earlier evaluation. It is indicative, not a production guarantee, and I do not claim it generalises to all phishing.',
    links: [
      { label: 'Repository', href: 'https://github.com/SubrataSaha8191/WEBGuard' },
      { label: 'Live', href: 'https://webguard-phis.vercel.app/' },
    ],
    img: '/work/webguard.webp',
    tags: ['ML', 'Security', 'CV'],
  },
];

export const arsenal = [
  { id: 'lang', title: 'Languages', note: 'Low-level to high-level', tools: ['Python', 'TypeScript', 'JavaScript', 'Rust', 'C', 'C++', 'Java'] },
  { id: 'ui', title: 'Interface', note: 'What people touch', tools: ['React', 'Next.js', 'React Native', 'Tailwind CSS', 'HTML / CSS', 'GSAP', 'Three.js'] },
  { id: 'svc', title: 'Services & Data', note: 'What answers the request', tools: ['Node.js', 'Express', 'FastAPI', 'MongoDB', 'REST APIs', 'Docker'] },
  { id: 'ai', title: 'Intelligence', note: 'What learns and decides', tools: ['PyTorch', 'scikit-learn', 'Hugging Face', 'Ollama', 'RAG', 'LLM integrations', 'Training & evaluation'] },
  { id: 'env', title: 'Environment', note: 'Where it gets built', tools: ['Linux / Ubuntu', 'Git & GitHub', 'VS Code', 'Antigravity IDE', 'Postman'] },
];

// Dates are intentionally omitted unless they are known. Add `when: '2026'` to show one.
