// Edit this file to change what the profile shows.
// Only PUBLIC repos go in `projects`: the generator refuses private ones.
export default {
  login: "hnmnhnmn",
  name: "Nguyen Van Huy",
  title: "Fullstack & Android Developer",
  tagline: "A young boy learns to code",
  subtitle: "Web apps with TypeScript & PHP, Android apps with Kotlin.",
  chips: ["Fullstack Web", "Android · Kotlin", "Self-hosted VPS"],
  location: "Viet Nam",
  website: "https://vanhuy.tech",
  // WakaTime: set `wakatime` to your username (profile must be public),
  // or add a WAKATIME_API_KEY secret. The card is skipped if neither works.
  wakatime: "",
  experience: [
    { role: "Software Engineer", company: "FPT Software", when: "10/2024 – now", where: "Da Nang", stack: "Java · Spring Boot · Microservices" },
    { role: "Mobile Engineer", company: "Nanobyte", when: "3/2024 – 10/2024", where: "Da Nang", stack: "Android · Kotlin" },
    { role: "Android & Back-end Engineer", company: "Lutech", when: "2021 – 2024", where: "Da Nang", stack: "Android · Node.js" },
  ],
  education: { degree: "Engineer of Information Technology", school: "Da Nang Univ. of Technology and Science", when: "Graduated 03/2022", extra: ["TOEIC 800 · English B2", "Japanese N4"] },
  linkedin: "",
  skills: [
    { group: "Languages", items: ["Java", "Kotlin", "Swift", "TypeScript", "JavaScript", "Python", "PHP"] },
    { group: "Backend", items: ["Spring Boot", "Spring Cloud", "Microservices", "Node.js", "REST APIs"] },
    { group: "Frontend", items: ["React", "Next.js", "HTML5", "CSS3"] },
    { group: "Mobile", items: ["Android", "Jetpack Compose", "SwiftUI", "Coroutines", "Hilt", "Room"] },
    { group: "Data", items: ["MySQL", "MongoDB", "SQLite", "Realm"] },
    { group: "DevOps", items: ["Docker", "Jenkins", "CI/CD", "Nginx", "Linux VPS", "Git"] },
    { group: "Quality", items: ["JUnit", "TDD", "SonarQube", "Integration testing"] },
  ],
  projects: [
    { repo: "CVE-Lens", name: "CVE-Lens", url: "https://hnmnhnmn.github.io/CVE-Lens/", desc: "Zero-install CVE scanner for npm & PyPI. One HTML file, code never leaves your machine." },
    { repo: "Currency-Converter", name: "Currency Converter", desc: "Android currency converter app written in Kotlin." },
    { repo: "Simple-Note-App-Room-Database", name: "Simple Note", desc: "Android note app backed by Room database." },
    { repo: "ToDoListWebToApp", name: "ToDo Web → App", desc: "A web to-do list packaged as a mobile app with Capacitor." },
    { repo: "Swipe-and-Drag-Recyclewer-View-Android", name: "Swipe & Drag List", desc: "Android RecyclerView with swipe and drag-to-reorder." },
    { repo: "React_Learning", name: "React Learning", url: "https://react-learning-lac.vercel.app", desc: "Notes and exercises from learning React." },
  ],
};
