import type { Experience } from "../types/experiences";

const EXPERIENCE_LOGO_BASE = "https://assets.jyotimoydas.in/images/experience";

export const EXPERIENCES: Experience[] = [
  {
    id: "free-code-syndicate",
    companyName: "The Free Code Syndicate",
    companyLogo: `${EXPERIENCE_LOGO_BASE}/free-code-syndicate.jpg`,
    location: "Guwahati, Assam, India (On-site)",
    isCurrentEmployer: true,
    positions: [
      {
        id: "fcs-maintainer-mentor",
        title: "Maintainer and Mentor",
        employmentPeriod: {
          start: "08.2026",
        },
        employmentType: "Part-time",
        icon: "code",
        isExpanded: true,
        description: `- Actively contributed to the growth of The Free Code Syndicate community by promoting free and open-source software.
- Mentored new members, fostering an inclusive environment that encourages collaboration and innovation.
- Advocated for open-source ownership and helped build community tools like GitGud.`,
        skills: [
          "Open Source",
          "Mentorship",
          "TypeScript",
          "Rust",
          "Tauri",
          "Git",
        ],
      },
    ],
  },
  {
    id: "iit-guwahati",
    companyName: "Indian Institute of Technology, Guwahati",
    companyLogo: `${EXPERIENCE_LOGO_BASE}/iit-guwahati.jpg`,
    location: "Guwahati, Assam, India (Hybrid)",
    positions: [
      {
        id: "iitg-rd-intern",
        title: "Research and Development Intern",
        employmentPeriod: {
          start: "06.2026",
          end: "10.2026",
        },
        employmentType: "Internship",
        icon: "code",
        isExpanded: true,
        description: `- Built **AakashSanchar**, an interactive geospatial News Heatmap Dashboard that aggregates global news and displays it live on a map, under Dr. Prithwijit Guha (Associate Professor, EEE, IIT Guwahati).
- Monitored economic market trends to provide real-time insights alongside news updates.
- Collaborated with researchers at IIT Guwahati to design responsive data visualizations and aggregation pipelines.`,
        skills: [
          "Front-End Development",
          "Data Aggregation",
          "Data Visualization",
          "Next.js",
          "TypeScript",
        ],
      },
    ],
  },
  {
    id: "open-source-ecosystem",
    companyName: "Open Source Ecosystem",
    location: "Remote",
    isCurrentEmployer: true,
    positions: [
      {
        id: "oss-contributor",
        title: "Contributor",
        employmentPeriod: {
          start: "2024",
        },
        employmentType: "Open Source",
        icon: "code",
        description: `- **Context7 (Upstash)**: Resolved critical ESM module resolution issues inherited from Node.js environments, enabling the MCP server to run seamlessly in AI IDEs like Cursor and Windsurf.
- **GitHub Pull Shark**: Recognized for consistent, high-impact pull requests across diverse open-source repositories.
- Actively maintaining and refining core libraries for developer tools and collaborative platforms.`,
        skills: ["TypeScript", "Node.js", "MCP", "Git", "Open Source"],
      },
    ],
  },
  {
    id: "gdg-gu",
    companyName: "Google Developer Group on Campus — GU",
    companyLogo: `${EXPERIENCE_LOGO_BASE}/gdg-gu.jpg`,
    location: "Guwahati, Assam, India (On-site)",
    positions: [
      {
        id: "gdg-gu-co-lead",
        title: "Co-Lead",
        employmentPeriod: {
          start: "09.2025",
          end: "07.2026",
        },
        employmentType: "Part-time",
        icon: "idea",
        description: `- Co-led technical initiatives, coding workshops, hackathons, and tech talks for the campus developer community.
- Contributed to community web platforms using Next.js 15, React 19, and Tailwind CSS 4.
- Orchestrated technical workflows and mentored student developers across university events.`,
        skills: [
          "Next.js",
          "React",
          "Tailwind CSS",
          "Blockchain",
          "Mentorship",
          "Community",
        ],
      },
    ],
  },
  {
    id: "gfg-gu",
    companyName: "GFG Campus Body — Gauhati University",
    companyLogo: `${EXPERIENCE_LOGO_BASE}/gfg-gu.jpg`,
    location: "Guwahati, Assam, India (On-site)",
    positions: [
      {
        id: "gfg-gu-co-lead",
        title: "Co-Lead",
        employmentPeriod: {
          start: "07.2025",
          end: "06.2026",
        },
        employmentType: "Part-time",
        icon: "code",
        description: `- Led the development of the official university chapter platform using Next.js 15, React 19, and Tailwind CSS 4.
- Organized coding workshops, hackathons, and tech talks to foster hands-on learning and collaboration.
- Orchestrated technical workflows and mentored junior developers within the university chapter.`,
        skills: [
          "Next.js",
          "React",
          "TypeScript",
          "Tailwind CSS",
          "DevOps",
          "GSAP",
        ],
      },
    ],
  },
];
