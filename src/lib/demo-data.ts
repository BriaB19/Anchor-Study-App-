import type { StudyData } from "./study-types";

function offsetHours(hours: number): string {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createDemoStudyData(): StudyData {
  const today = todayIsoDate();
  const nowIso = new Date().toISOString();

  return {
    courses: [
      { id: "c-bio", code: "BIO 204", title: "Cellular Neurobiology", instructor: "Dr. Hannah Lin", accentTone: "cobalt", canvasIcsUrl: null, createdAt: nowIso },
      { id: "c-econ", code: "ECON 310", title: "Applied Econometrics", instructor: "Prof. Marcus Reid", accentTone: "sage", canvasIcsUrl: null, createdAt: nowIso },
      { id: "c-hist", code: "HIST 218", title: "Modern European History", instructor: "Dr. Clara Novak", accentTone: "amber", canvasIcsUrl: null, createdAt: nowIso },
    ],
    topics: [
      {
        id: "t-synapse",
        courseId: "c-bio",
        title: "Synaptic Transmission & Plasticity",
        examDate: offsetHours(52),
        sortOrder: 0,
        updatedAt: nowIso,
        notesMarkdown: `# Synaptic Transmission & Plasticity\n\n## Core Mechanism\nAction potentials trigger **voltage-gated Ca2+ channels** at the presynaptic terminal, driving vesicle fusion via the SNARE complex.\n\n- **EPSP**: Na+ influx depolarizes the postsynaptic membrane.\n- **IPSP**: Cl- influx or K+ efflux hyperpolarizes the membrane.\n\n> Long-term potentiation (LTP) requires both glutamate binding and postsynaptic depolarization to expel the Mg2+ block from NMDA receptors.\n\n## High-Yield Recall\n- [x] Distinguish AMPA vs. NMDA receptor kinetics\n- [ ] Sketch early-phase vs. late-phase LTP signaling cascade\n- [ ] Review retrograde endocannabinoid inhibition`,
      },
      {
        id: "t-membrane",
        courseId: "c-bio",
        title: "Membrane Potentials & Ion Channels",
        examDate: offsetHours(52),
        sortOrder: 1,
        updatedAt: nowIso,
        notesMarkdown: `# Membrane Potentials\n\nUse the **Nernst equation** for a single ion and **Goldman-Hodgkin-Katz** when K+, Na+, and Cl- all contribute.\n\n\`\`\`\nE_ion = (61.5 / z) * log10([ion]_out / [ion]_in)\n\`\`\`\n\n- Resting membrane potential sits near \`-70 mV\` due to high resting K+ permeability.\n- Absolute refractory period locks inactivation gates on voltage-gated Na+ channels.`,
      },
      {
        id: "t-ols",
        courseId: "c-econ",
        title: "Instrumental Variables & Causal Inference",
        examDate: offsetHours(140),
        sortOrder: 0,
        updatedAt: nowIso,
        notesMarkdown: `# Instrumental Variables (2SLS)\n\nAn instrument \`Z\` identifies a causal effect of \`X\` on \`Y\` only when:\n\n1. **Relevance**: \`Cov(Z, X) != 0\` (check First-Stage F-stat > 10).\n2. **Exclusion restriction**: \`Z\` affects \`Y\` solely through \`X\`.\n\n> Weak instruments amplify finite-sample bias toward OLS and inflate standard errors.`,
      },
      {
        id: "t-panel",
        courseId: "c-econ",
        title: "Fixed Effects & Difference-in-Differences",
        examDate: offsetHours(140),
        sortOrder: 1,
        updatedAt: nowIso,
        notesMarkdown: `# Difference-in-Differences\n\n- Parallel trends assumption cannot be proven directly, only supported with pre-trend event studies.\n- Always cluster standard errors at the treatment unit level.`,
      },
      {
        id: "t-postwar",
        courseId: "c-hist",
        title: "Post-1945 Reconstruction & Integration",
        examDate: offsetHours(210),
        sortOrder: 0,
        updatedAt: nowIso,
        notesMarkdown: `# Post-1945 European Reconstruction\n\n## Key Turning Points\n- **1947**: Marshall Plan ties economic recovery to cross-border coordination.\n- **1951**: Treaty of Paris establishes the European Coal and Steel Community (ECSC).\n\n> Primary source tip: Contrast Jean Monnet's technocratic integration with De Gaulle's "Europe of Nations".`,
      },
    ],
    subtopics: [
      { id: "s-1", topicId: "t-synapse", title: "SNARE complex & vesicle exocytosis", isCompleted: true, nextReviewAtUtc: offsetHours(72), sortOrder: 0 },
      { id: "s-2", topicId: "t-synapse", title: "AMPA vs. NMDA receptor gating", isCompleted: true, nextReviewAtUtc: offsetHours(96), sortOrder: 1 },
      { id: "s-3", topicId: "t-synapse", title: "Early vs. late LTP signaling", isCompleted: false, nextReviewAtUtc: null, sortOrder: 2 },
      { id: "s-4", topicId: "t-synapse", title: "Paired-pulse facilitation problem set", isCompleted: false, nextReviewAtUtc: null, sortOrder: 3 },
      { id: "s-5", topicId: "t-membrane", title: "Nernst & GHK numerical drills", isCompleted: true, nextReviewAtUtc: offsetHours(48), sortOrder: 0 },
      { id: "s-6", topicId: "t-membrane", title: "Myelination & saltatory conduction", isCompleted: false, nextReviewAtUtc: null, sortOrder: 1 },
      { id: "s-7", topicId: "t-ols", title: "First-stage F-statistic diagnostics", isCompleted: true, nextReviewAtUtc: offsetHours(120), sortOrder: 0 },
      { id: "s-8", topicId: "t-ols", title: "Exclusion restriction counterexamples", isCompleted: false, nextReviewAtUtc: null, sortOrder: 1 },
      { id: "s-9", topicId: "t-panel", title: "Two-way fixed effects assumptions", isCompleted: false, nextReviewAtUtc: null, sortOrder: 0 },
      { id: "s-10", topicId: "t-postwar", title: "Marshall Plan archival memo analysis", isCompleted: true, nextReviewAtUtc: offsetHours(72), sortOrder: 0 },
      { id: "s-11", topicId: "t-postwar", title: "Treaty of Rome historiography notes", isCompleted: false, nextReviewAtUtc: null, sortOrder: 1 },
    ],
    topicFiles: [
      { id: "f-1", topicId: "t-synapse", assignmentId: null, name: "Lecture_09_Synaptic_Plasticity.pdf", fileType: "pdf", storagePath: null, externalUrl: "https://ocw.mit.edu", fileSizeBytes: 2450000, createdAt: nowIso },
      { id: "f-2", topicId: "t-synapse", assignmentId: null, name: "NMDA_LTP_Diagram_Pack.pdf", fileType: "slides", storagePath: null, externalUrl: "https://ocw.mit.edu", fileSizeBytes: 1180000, createdAt: nowIso },
      { id: "f-3", topicId: "t-membrane", assignmentId: null, name: "Ion_Channel_Problem_Set_4.pdf", fileType: "pdf", storagePath: null, externalUrl: "https://ocw.mit.edu", fileSizeBytes: 840000, createdAt: nowIso },
      { id: "f-4", topicId: "t-ols", assignmentId: null, name: "Stata_2SLS_DoFile_Guide.pdf", fileType: "notes", storagePath: null, externalUrl: "https://ocw.mit.edu", fileSizeBytes: 615000, createdAt: nowIso },
      { id: "f-5", topicId: "t-postwar", assignmentId: "d-1", name: "Schuman_Declaration_Primary_Source.pdf", fileType: "pdf", storagePath: null, externalUrl: "https://ocw.mit.edu", fileSizeBytes: 420000, createdAt: nowIso },
    ],
    deadlines: [
      { id: "d-1", courseId: "c-hist", topicId: "t-postwar", title: "Primary Source Essay: Marshall Plan", kind: "assignment", dueAt: offsetHours(16), gradeWeight: 20, status: "in_progress", isExam: false, externalUid: null, previousDueAtUtc: null, dueDateChangedAt: null, estimatedMinutes: 90, isCompleted: false },
      { id: "d-2", courseId: "c-bio", topicId: "t-synapse", title: "Midterm Exam 2: Synapses & Channels", kind: "exam", dueAt: offsetHours(52), gradeWeight: 25, status: "todo", isExam: true, externalUid: null, previousDueAtUtc: null, dueDateChangedAt: null, estimatedMinutes: 150, isCompleted: false },
      { id: "d-3", courseId: "c-econ", topicId: "t-ols", title: "Problem Set 5: Instrumental Variables", kind: "assignment", dueAt: offsetHours(108), gradeWeight: 10, status: "todo", isExam: false, externalUid: null, previousDueAtUtc: null, dueDateChangedAt: null, estimatedMinutes: 75, isCompleted: false },
      { id: "d-4", courseId: "c-bio", topicId: "t-membrane", title: "Patch-Clamp Lab Summary", kind: "lab", dueAt: offsetHours(168), gradeWeight: 10, status: "todo", isExam: false, externalUid: null, previousDueAtUtc: null, dueDateChangedAt: null, estimatedMinutes: 45, isCompleted: false },
      { id: "d-5", courseId: "c-econ", topicId: "t-panel", title: "Pre-Lecture Panel Data Reading", kind: "reading", dueAt: offsetHours(-8), gradeWeight: 5, status: "completed", isExam: false, externalUid: null, previousDueAtUtc: null, dueDateChangedAt: null, estimatedMinutes: 30, isCompleted: true },
    ],
    dailyTodos: [
      { id: "td-1", courseId: "c-hist", title: "Verify Chicago citations in Marshall Plan essay", estimatedMinutes: 25, isCompleted: false, scheduledDate: today, isRescued: false },
      { id: "td-2", courseId: "c-bio", title: "Sketch LTP signaling cascade from memory", estimatedMinutes: 25, isCompleted: false, scheduledDate: today, isRescued: false },
      { id: "td-3", courseId: "c-econ", title: "Check first-stage F-stat in Problem Set 5", estimatedMinutes: 30, isCompleted: true, scheduledDate: today, isRescued: false },
    ],
    preflights: [
      {
        id: "pf-1",
        courseId: "c-hist",
        deadlineId: "d-1",
        assignmentTitle: "Primary Source Essay: Marshall Plan",
        draftFileName: "Marshall_Plan_Essay_Draft_v2.md",
        draftStoragePath: null,
        draftText:
          "The European Recovery Program of 1947 reshaped Western Europe not merely through capital inflows, but by conditioning aid on coordinated supranational planning. Drawing on George Marshall's Harvard address and French Ministry of Finance archival memos, this essay argues that institutional coordination mattered more than raw dollar volume.\n\nIn the counterargument section, we address Alan Milward's thesis that European recovery was already underway prior to 1948, showing how Marshall Plan counterpart funds still relieved critical foreign-exchange bottlenecks in France and West Germany. All primary documents are cited using Chicago footnotes with a complete bibliography.",
        rubricFileName: "HIST218_Essay_Rubric.txt",
        rubricStoragePath: null,
        rubricText:
          "1. Clear, arguable thesis statement grounded in post-1945 historiography (25 pts)\n2. Direct analysis of at least two primary source documents (30 pts)\n3. Engagement with one scholarly counterargument or secondary historian (20 pts)\n4. Chicago footnote citations and formatted bibliography (15 pts)\n5. Concise academic prose within 1,500–2,000 word limit (10 pts)",
        checklist: [
          { id: "crit-1", criterion: "Clear, arguable thesis statement grounded in post-1945 historiography", weight: "25 pts", checked: true, note: "Thesis stated in paragraph 1" },
          { id: "crit-2", criterion: "Direct analysis of at least two primary source documents", weight: "30 pts", checked: true, note: "Harvard address + French finance memos" },
          { id: "crit-3", criterion: "Engagement with one scholarly counterargument or secondary historian", weight: "20 pts", checked: true, note: "Addresses Milward's recovery thesis" },
          { id: "crit-4", criterion: "Chicago footnote citations and formatted bibliography", weight: "15 pts", checked: false, note: "Double-check footnote 6 page range" },
          { id: "crit-5", criterion: "Concise academic prose within 1,500–2,000 word limit", weight: "10 pts", checked: false, note: "Verify final word count" },
        ],
        updatedAt: nowIso,
      },
    ],
    pomodoroSessions: [
      { id: "ps-1", subtopicId: "s-2", plannedMinutes: 25, actualMinutes: 25, microGoal: "Compare AMPA vs NMDA kinetics", completed: true, createdAt: offsetHours(-5) },
    ],
  };
}