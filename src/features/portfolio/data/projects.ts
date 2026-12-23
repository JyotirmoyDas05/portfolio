import type { Project } from "../types/projects";

const PROJECT_IMAGE_BASE = "https://assets.jyotimoydas.in/images/projects";

export const PROJECTS: Project[] = [
  {
    id: "attendx",
    title: "AttendX",
    description:
      "Android app built with Kotlin & Jetpack Compose for self-attendance tracking, smart timetables, and peer comparison.",
    image: `${PROJECT_IMAGE_BASE}/attendx.png`,
    link: "https://github.com/JyotirmoyDas05/AttendX",
    repoUrl: "https://github.com/JyotirmoyDas05/AttendX",
    techStack: [
      { label: "Kotlin", iconKey: "kotlin" },
      { label: "Jetpack Compose", iconKey: "jetpack-compose" },
      { label: "Android", iconKey: "android" },
      { label: "Material 3 Expressive", iconKey: "material3" },
    ],
    skills: ["Kotlin", "Jetpack Compose", "Android", "Material 3 Expressive"],
  },
  {
    id: "colabdraw",
    title: "ColabDraw",
    description:
      "Real-time collaborative whiteboard with hand-drawn style, end-to-end encryption, and offline PWA support.",
    image: `${PROJECT_IMAGE_BASE}/colabdraw.png`,
    link: "https://colab-draw.vercel.app",
    liveUrl: "https://colab-draw.vercel.app",
    repoUrl: "https://github.com/JyotirmoyDas05/ColabDraw",
    techStack: [
      { label: "Next.js", iconKey: "nextjs2" },
      { label: "TypeScript", iconKey: "typescript" },
      { label: "Appwrite", iconKey: "appwrite" },
      { label: "Tailwind CSS", iconKey: "tailwindcss" },
    ],
    skills: ["Next.js", "TypeScript", "Appwrite", "Tailwind CSS"],
  },
  {
    id: "bigosee",
    title: "BigOsee",
    description:
      "Interactive DSA analyzer and algorithm visualizer built to make complexity and execution flow click visually.",
    image: `${PROJECT_IMAGE_BASE}/bigosee.png`,
    link: "https://bigosee.jyotimoydas.in",
    liveUrl: "https://bigosee.jyotimoydas.in",
    repoUrl: "https://github.com/JyotirmoyDas05/BigOsee",
    techStack: [
      { label: "Next.js", iconKey: "nextjs2" },
      { label: "React", iconKey: "react" },
      { label: "TypeScript", iconKey: "typescript" },
      { label: "Tailwind CSS", iconKey: "tailwindcss" },
    ],
    skills: ["Next.js", "React", "TypeScript", "Tailwind CSS"],
  },
  {
    id: "terminaltube",
    title: "TerminalTube",
    description:
      "Terminal media player to watch videos, GIFs, and images right inside your terminal while agents vibecode.",
    image: `${PROJECT_IMAGE_BASE}/terminaltube.png?v=2`,
    link: "https://github.com/JyotirmoyDas05/terminaltube",
    repoUrl: "https://github.com/JyotirmoyDas05/terminaltube",
    techStack: [
      { label: "Go", iconKey: "golang" },
      { label: "Bubble Tea", iconKey: "bubbletea" },
      { label: "FFmpeg", iconKey: "ffmpeg" },
    ],
    skills: ["Go", "Bubble Tea", "FFmpeg", "SIXEL"],
  },
  {
    id: "openpilot",
    title: "OpenPilot",
    description:
      "Stylish, terminal-first multi-model AI coding agent with LSP context, sessions, and MCP extensibility.",
    image: `${PROJECT_IMAGE_BASE}/openpilot.png?v=2`,
    link: "https://github.com/JyotirmoyDas05/OpenPilot",
    repoUrl: "https://github.com/JyotirmoyDas05/OpenPilot",
    techStack: [
      { label: "Go", iconKey: "golang" },
      { label: "MCP", iconKey: "mcp" },
      { label: "LSP", iconKey: "lsp" },
    ],
    skills: ["Go", "MCP", "LSP", "AI Agent"],
  },
  {
    id: "hack-a-bot",
    title: "Hack-a-Bot",
    description:
      "Discord bot that scrapes and delivers curated hackathons and dev opportunities directly to your server.",
    image: `${PROJECT_IMAGE_BASE}/hack-a-bot.png`,
    link: "https://github.com/JyotirmoyDas05/Hack-a-Bot",
    repoUrl: "https://github.com/JyotirmoyDas05/Hack-a-Bot",
    techStack: [
      { label: "Python", iconKey: "python" },
      { label: "Discord", iconKey: "discord" },
      { label: "MongoDB", iconKey: "mongodb" },
      { label: "Docker", iconKey: "docker" },
    ],
    skills: ["Python", "Discord", "MongoDB", "Docker"],
  },
  {
    id: "gitgud",
    title: "GitGud",
    description:
      "Hands-on interactive app to learn and master Git and GitHub through real terminal challenges.",
    image: `${PROJECT_IMAGE_BASE}/gitgud.png`,
    link: "https://thefreecodesubculture.github.io/GitGud/",
    liveUrl: "https://thefreecodesubculture.github.io/GitGud/",
    repoUrl: "https://github.com/TheFreeCodeSubculture/GitGud",
    techStack: [
      { label: "Tauri", iconKey: "tauri" },
      { label: "Rust", iconKey: "rust" },
      { label: "TypeScript", iconKey: "typescript" },
      { label: "Git", iconKey: "git" },
    ],
    skills: ["Tauri", "Rust", "TypeScript", "Git"],
  },
];
