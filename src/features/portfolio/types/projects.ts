export type ProjectTechItem = {
  label: string;
  /** Key in TECH_STACK or custom icon key in ProjectTechIcon. */
  iconKey: string;
};

export type Project = {
  /** Stable unique identifier. */
  id: string;
  title: string;
  /** Concise summary shown on the project card. */
  description: string;
  /** Framed preview image URL (hosted on R2). */
  image: string;
  /** Primary URL (live site if available, else repository). */
  link: string;
  /** Live deployed site URL, if available. */
  liveUrl?: string;
  /** Source code repository URL. */
  repoUrl: string;
  /** Tech stack badges rendered with icons on the card. */
  techStack: ProjectTechItem[];
  /** Skill labels for LLMs and metadata routes. */
  skills: string[];
};
