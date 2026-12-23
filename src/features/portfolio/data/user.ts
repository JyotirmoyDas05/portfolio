import type { User } from "@/features/portfolio/types/user";

export const USER = {
  firstName: "Jyotirmoy",
  lastName: "Das",
  displayName: "Jyotirmoy Das",
  username: "JyotirmoyDas05",
  gender: "male",
  pronouns: "he/him",
  bio: "Creating with code. Small details matter.",
  flipSentences: [
    "Creating with code. Small details matter.",
    "Full Stack Developer",
    "Open Source Contributor",
  ],
  address: "India",
  email: "anlvdGltb3lkYXNjc2VAZ21haWwuY29t", // Base64 encoded for spam protection
  website: "https://jyotimoydas.in",
  jobTitle: "Full Stack Developer",
  jobs: [
    {
      title: "Full Stack Developer",
      company: "For Myself",
      website: "https://jyotimoydas.in",
    },
  ],
  about: `Hey, I'm **Jyotirmoy**, a CS undergrad and full-stack engineer based in Guwahati, India.

I love **building** real tools across **web**, **Android**, and the **terminal** — usually starting from my own daily headaches.

I obsess over **micro-interactions** and tactile details that make software feel **alive**.

Previously an R&D intern at **IIT Guwahati**, now maintaining & mentoring **Opensource Stuff** at [TheFreeCodeSubculture](https://thefreecodesubculture.github.io/fcs-site/). Off the clock, I play video games.`,
  avatar: "https://github.com/JyotirmoyDas05.png",
  avatarReal: "https://assets.jyotimoydas.in/images/Avatar_Real.jpg",
  ogImage: "https://assets.jyotimoydas.in/images/og-image2.png",
  namePronunciationUrl: "",
  timeZone: "Asia/Kolkata",
  keywords: ["jyotirmoydas", "jyotirmoy das", "jyotirmoy", "das"],
  dateCreated: "2025-12-21", // YYYY-MM-DD
} satisfies User;
