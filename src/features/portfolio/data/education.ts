import type { Experience } from "../types/experiences";

const EXPERIENCE_LOGO_BASE = "https://assets.jyotimoydas.in/images/experience";

export const EDUCATION: Experience[] = [
  {
    id: "gauhati-university",
    companyName: "Gauhati University Institute of Science and Technology",
    companyLogo: `${EXPERIENCE_LOGO_BASE}/gauhati-university.png`,
    location: "Guwahati, Assam, India",
    positions: [
      {
        id: "c47f5903-88ae-4512-8a50-0b91b0cf99b6",
        title: "B.Tech in Computer Science and Engineering",
        employmentPeriod: {
          start: "08.2024",
          end: "2028",
        },
        icon: "education",
        description: `- Pursuing a Bachelor of Technology (B.Tech) in Computer Science Engineering.
- Achieved 4th Position — HACK-To-HIRE Ideathon 2025.`,
        skills: [
          "C++",
          "C",
          "Python",
          "Data Structures",
          "Algorithms",
          "Systems Design",
          "Distributed Systems",
          "Software Engineering",
        ],
      },
    ],
  },
  {
    id: "schooling",
    companyName: "Schooling",
    location: "Guwahati, Assam, India",
    positions: [
      {
        id: "70131ed8-36d9-4e54-8c78-eaed18240eca",
        title: "Cambridge International School Guwahati",
        employmentPeriod: {
          start: "06.2023",
          end: "04.2024",
        },
        icon: "education",
        description: `- Completed 12th Standard — Physics, Chemistry, Biology, Mathematics, English, Physical Education (86%).`,
      },
      {
        id: "36c4c6fb-02d0-48c0-8947-fda6e9a24af7",
        title: "Kendriya Vidyalaya Khanapara, Guwahati",
        employmentPeriod: {
          start: "06.2012",
          end: "05.2023",
        },
        icon: "education",
        description: `- Achieved **9.89** CGPA in 10th Standard and Outstanding Student honors (Grades 6–9).
- Achieved city and national awards including 5th Position (State Level English Olympiad 2016), 10th Position (Zonal National Science Olympiad 2017), and 2nd Prize (5th Regional Abacus Competition 2019).`,
      },
    ],
  },
];
